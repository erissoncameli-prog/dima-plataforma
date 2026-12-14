-- Testes de 20261226_viagem_devolucao_unesco (envio da devolução à UNESCO antes da confirmação).
-- Roda em PRODUÇÃO dentro de transação desfeita (begin … rollback): usa uma devolução de diárias 'devolvido' e uma
-- passagem 'aguardando_unesco' reais, um financeiro fora do protocolo e quem criou o protocolo. Nada fica gravado.
--   uso (SQL Editor ou execute_sql): colar o arquivo inteiro.
begin;
do $$
declare
  d   viagem_devolucoes%rowtype;
  pa  viagem_devolucoes%rowtype;
  p   viagem_protocolos%rowtype;
  fin uuid; criador uuid; outro uuid;
  r   jsonb; v text; n0 int; n1 int; ok boolean;
  claims text;
begin
  select * into d from viagem_devolucoes where componente = 'diaria' and status = 'devolvido' and comprovante_url is not null
   order by criado_em limit 1;
  if d.id is null then raise notice 'sem devolução de diárias em "devolvido": testes pulados'; return; end if;
  select * into p from viagem_protocolos where id = d.protocolo_id;
  criador := p.criado_por;
  select u.id into fin from usuarios u where u.ativo and u.perfil = 'financeiro'
     and fn_usuario_modulo(u.id, 'viagens') and fn_viagem_participa(p.id, u.id) is null limit 1;
  if fin is null then
    select u.id into fin from usuarios u where u.ativo and u.perfil = 'super_admin' and fn_viagem_participa(p.id, u.id) is null limit 1;
  end if;
  select u.id into outro from usuarios u where u.ativo and u.perfil in ('tecnico','visualizador','consultor_externo')
     and fn_viagem_participa(p.id, u.id) is null limit 1;

  -- 1. financeiro fora do protocolo pode enviar
  v := fn_viagem_dev_unesco_bloqueio(d.id, fin);
  if v is not null then raise exception '1 falhou: financeiro deveria poder enviar (%)', v; end if;
  raise notice '1 ok: financeiro fora do protocolo pode enviar';

  -- 2. quem pediu não envia
  if criador is not null then
    v := fn_viagem_dev_unesco_bloqueio(d.id, criador);
    if v is null or v not like 'SEGREGACAO%' then raise exception '2 falhou: quem pediu deveria ser barrado (%)', v; end if;
    raise notice '2 ok: quem pediu o protocolo não envia';
  end if;

  -- 3. perfil sem permissão
  if outro is not null then
    v := fn_viagem_dev_unesco_bloqueio(d.id, outro);
    if v is null or v not like 'SEM_PERMISSAO%' then raise exception '3 falhou: perfil sem permissão passou (%)', v; end if;
    raise notice '3 ok: técnico/visualizador não envia';
  end if;

  -- 4. confirmar sem envio é recusado pelo gatilho
  update viagem_devolucoes set unesco_enviado_em = null where id = d.id;
  ok := false;
  begin
    update viagem_devolucoes set status = 'confirmado' where id = d.id;
  exception when others then
    ok := sqlerrm like 'DEVOLUCAO_SEM_UNESCO%';
  end;
  if not ok then raise exception '4 falhou: confirmar sem envio à UNESCO deveria ser recusado'; end if;
  raise notice '4 ok: confirmar sem envio à UNESCO é recusado';

  -- 5. a tela vê "falta enviar"
  claims := json_build_object('sub', fin, 'role', 'authenticated')::text;
  perform set_config('request.jwt.claims', claims, true);
  r := fn_viagem_devolucao_pode_confirmar(d.id);
  if coalesce((r->>'pode')::boolean, true) or not coalesce((r->>'falta_unesco')::boolean, false) then
    raise exception '5 falhou: pode_confirmar = %', r;
  end if;
  r := fn_viagem_devolucao_pode_enviar_unesco(d.id);
  if not coalesce((r->>'pode')::boolean, false) then raise exception '5 falhou: pode_enviar = %', r; end if;
  raise notice '5 ok: tela pede o envio antes de confirmar';

  -- 6. reserva e trava contra envio em dobro
  update viagem_devolucoes set unesco_envio_trava_ate = null where id = d.id;
  perform fn_viagem_dev_unesco_reservar(fin, d.id, 300);
  ok := false;
  begin
    perform fn_viagem_dev_unesco_reservar(fin, d.id, 300);
  exception when others then ok := sqlerrm like 'ENVIO_EM_ANDAMENTO%';
  end;
  if not ok then raise exception '6 falhou: segunda reserva deveria ser recusada'; end if;
  raise notice '6 ok: segundo envio simultâneo é recusado';

  -- 7. falha no envio solta a trava
  perform fn_viagem_dev_unesco_registrar(fin, d.id, false, 0);
  perform fn_viagem_dev_unesco_reservar(fin, d.id, 300);
  raise notice '7 ok: falha no e-mail solta a trava';

  -- 8. registro do envio
  select unesco_envios into n0 from viagem_devolucoes where id = d.id;
  perform fn_viagem_dev_unesco_registrar(fin, d.id, true, 1);
  select unesco_envios into n1 from viagem_devolucoes where id = d.id;
  if n1 <> n0 + 1 or (select unesco_enviado_em from viagem_devolucoes where id = d.id) is null then
    raise exception '8 falhou: envio não registrado';
  end if;
  if not exists (select 1 from viagem_notif_log where protocolo_id = d.protocolo_id and evento = 'devolucao_unesco'
                  and enviado_por = fin and enviado_em > now() - interval '1 minute') then
    raise exception '8 falhou: sem linha no viagem_notif_log';
  end if;
  raise notice '8 ok: envio registrado (data, contagem, histórico)';

  -- 9. agora pode confirmar
  r := fn_viagem_devolucao_pode_confirmar(d.id);
  if not coalesce((r->>'pode')::boolean, false) or r->>'hash' is null then raise exception '9 falhou: %', r; end if;
  raise notice '9 ok: depois do envio o financeiro pode confirmar';

  -- 10. reinformar o mesmo comprovante mantém o envio; comprovante novo anula
  if criador is not null then
    perform set_config('request.jwt.claims', json_build_object('sub', criador, 'role', 'authenticated')::text, true);
    d.unesco_enviado_em := null;
    r := fn_viagem_devolucao_informar(d.id, d.valor_informado_brl, d.dt_devolucao, d.comprovante_url, d.comprovante_nome, d.comprovante_sha256);
    if (r->>'reenviar_unesco')::boolean or (select unesco_enviado_em from viagem_devolucoes where id = d.id) is null then
      raise exception '10 falhou: mesmo comprovante não deveria anular o envio (%)', r;
    end if;
    r := fn_viagem_devolucao_informar(d.id, d.valor_informado_brl, d.dt_devolucao, d.comprovante_url, d.comprovante_nome, repeat('a', 64));
    if not (r->>'reenviar_unesco')::boolean or (select unesco_enviado_em from viagem_devolucoes where id = d.id) is not null then
      raise exception '10 falhou: comprovante novo deveria anular o envio (%)', r;
    end if;
    raise notice '10 ok: comprovante trocado depois do envio exige novo envio';
  end if;

  -- 11. passagem aguardando a UNESCO pode ser pedida
  select * into pa from viagem_devolucoes where componente = 'passagem' and status = 'aguardando_unesco' limit 1;
  if pa.id is not null then
    v := fn_viagem_dev_unesco_bloqueio(pa.id, fin);
    if v is not null and v not like 'SEGREGACAO%' then raise exception '11 falhou: passagem (%)', v; end if;
    raise notice '11 ok: pedido de reembolso da passagem liberado';
  end if;

  -- 12. cliente não executa as funções do servidor
  if has_function_privilege('authenticated', 'public.fn_viagem_dev_unesco_reservar(uuid,uuid,int)', 'execute')
     or has_function_privilege('authenticated', 'public.fn_viagem_dev_unesco_registrar(uuid,uuid,boolean,int)', 'execute')
     or has_function_privilege('anon', 'public.fn_viagem_devolucao_pode_enviar_unesco(uuid)', 'execute') then
    raise exception '12 falhou: permissão de execução aberta demais';
  end if;
  raise notice '12 ok: reservar/registrar só service_role; anon sem acesso';
end $$;
rollback;

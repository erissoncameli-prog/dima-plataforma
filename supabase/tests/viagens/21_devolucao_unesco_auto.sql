-- Testes de 20261227_viagem_devolucao_unesco_auto (comprovante das diárias vai à UNESCO automaticamente).
-- Roda em PRODUÇÃO dentro de transação desfeita (begin … rollback): usa uma devolução de diárias 'devolvido' real e
-- quem criou o protocolo. Nada fica gravado (nem e-mail: a Edge Function não é chamada aqui).
--   uso (SQL Editor ou execute_sql): colar o arquivo inteiro.
begin;
do $$
declare
  d  viagem_devolucoes%rowtype;
  p  viagem_protocolos%rowtype;
  x  viagem_devolucoes%rowtype;
  criador uuid; fin uuid;
  r  jsonb; ok boolean; i int;
begin
  select * into d from viagem_devolucoes where componente = 'diaria' and status = 'devolvido' and comprovante_url is not null
   order by criado_em limit 1;
  if d.id is null then raise notice 'sem devolução de diárias em "devolvido": testes pulados'; return; end if;
  select * into p from viagem_protocolos where id = d.protocolo_id;
  criador := p.criado_por;
  select u.id into fin from usuarios u where u.ativo and u.perfil in ('financeiro','super_admin')
     and fn_usuario_modulo(u.id, 'viagens') and fn_viagem_participa(p.id, u.id) is null order by u.perfil limit 1;

  -- 1. comprovante gravado e não enviado ⇒ pendente do envio automático
  update viagem_devolucoes set unesco_enviado_em = null, unesco_auto_tentativas = 0, unesco_envio_trava_ate = null where id = d.id;
  if not exists (select 1 from fn_viagem_dev_unesco_auto_pendentes() t where t = d.id) or fn_viagem_dev_unesco_auto_contar() < 1 then
    raise exception '1 falhou: devolução deveria estar pendente do envio automático';
  end if;
  raise notice '1 ok: comprovante gravado fica pendente do envio automático';

  -- 2. reserva automática e trava
  perform fn_viagem_dev_unesco_reservar_auto(d.id, 300);
  if exists (select 1 from fn_viagem_dev_unesco_auto_pendentes() t where t = d.id) then
    raise exception '2 falhou: reservada não deveria aparecer como pendente';
  end if;
  ok := false;
  begin perform fn_viagem_dev_unesco_reservar_auto(d.id, 300);
  exception when others then ok := sqlerrm like 'ENVIO_EM_ANDAMENTO%'; end;
  if not ok then raise exception '2 falhou: segunda reserva automática deveria ser recusada'; end if;
  raise notice '2 ok: reserva automática conta a tentativa e trava';

  -- 3. registro do envio automático (sem pessoa)
  perform fn_viagem_dev_unesco_registrar(null, d.id, true, 1);
  select * into x from viagem_devolucoes where id = d.id;
  if x.unesco_enviado_em is null or not x.unesco_enviado_auto or x.unesco_enviado_por is not null then
    raise exception '3 falhou: envio automático não registrado direito';
  end if;
  if not exists (select 1 from viagem_notif_log where protocolo_id = d.protocolo_id and evento = 'devolucao_unesco_auto'
                  and enviado_por is null and enviado_em > now() - interval '1 minute') then
    raise exception '3 falhou: sem linha devolucao_unesco_auto no viagem_notif_log';
  end if;
  if exists (select 1 from fn_viagem_dev_unesco_auto_pendentes() t where t = d.id) then
    raise exception '3 falhou: enviada não deveria seguir pendente';
  end if;
  raise notice '3 ok: envio automático registrado (sem pessoa, histórico próprio)';

  -- 4. depois do envio automático o financeiro pode confirmar
  if fin is not null then
    perform set_config('request.jwt.claims', json_build_object('sub', fin, 'role', 'authenticated')::text, true);
    r := fn_viagem_devolucao_pode_confirmar(d.id);
    if not coalesce((r->>'pode')::boolean, false) then raise exception '4 falhou: %', r; end if;
    raise notice '4 ok: após o envio automático o financeiro pode confirmar';
  end if;

  -- 5. comprovante trocado ⇒ envio anulado e volta a ser pendente, com as tentativas zeradas
  if criador is not null then
    update viagem_devolucoes set unesco_auto_tentativas = 3 where id = d.id;
    perform set_config('request.jwt.claims', json_build_object('sub', criador, 'role', 'authenticated')::text, true);
    r := fn_viagem_devolucao_informar(d.id, d.valor_informado_brl, d.dt_devolucao, d.comprovante_url, d.comprovante_nome, repeat('b', 64));
    select * into x from viagem_devolucoes where id = d.id;
    if not (r->>'reenviar_unesco')::boolean or x.unesco_enviado_em is not null or x.unesco_enviado_auto
       or x.unesco_auto_tentativas <> 0 or not exists (select 1 from fn_viagem_dev_unesco_auto_pendentes() t where t = d.id) then
      raise exception '5 falhou: comprovante novo deveria voltar a ser enviado sozinho (%)', r;
    end if;
    -- mesmo comprovante de novo não mexe nas tentativas
    update viagem_devolucoes set unesco_auto_tentativas = 2 where id = d.id;
    r := fn_viagem_devolucao_informar(d.id, d.valor_informado_brl, d.dt_devolucao, d.comprovante_url, d.comprovante_nome, repeat('b', 64));
    if (select unesco_auto_tentativas from viagem_devolucoes where id = d.id) <> 2 then
      raise exception '5 falhou: mesmo comprovante não deveria zerar as tentativas';
    end if;
    raise notice '5 ok: comprovante trocado sai de novo sozinho, o mesmo não reinicia';
  end if;

  -- 6. cinco falhas ⇒ sai da fila automática (botão) e o financeiro é avisado na tarefa
  update viagem_devolucoes set unesco_enviado_em = null, unesco_auto_tentativas = 0, unesco_envio_trava_ate = null where id = d.id;
  for i in 1..5 loop
    update viagem_devolucoes set unesco_envio_trava_ate = null where id = d.id;
    perform fn_viagem_dev_unesco_reservar_auto(d.id, 300);
    perform fn_viagem_dev_unesco_registrar(null, d.id, false, 0);
    perform fn_viagem_dev_unesco_auto_falhou(d.id, 'teste ' || i);
  end loop;
  update viagem_devolucoes set unesco_envio_trava_ate = null where id = d.id;
  select * into x from viagem_devolucoes where id = d.id;
  if x.unesco_auto_tentativas <> 5 or x.unesco_auto_erro <> 'teste 5'
     or exists (select 1 from fn_viagem_dev_unesco_auto_pendentes() t where t = d.id) then
    raise exception '6 falhou: depois de 5 falhas não deveria seguir automático';
  end if;
  if d.tarefa_financeiro_id is not null and x.informado_por is not null
     and exists (select 1 from tarefas t where t.id = d.tarefa_financeiro_id and t.status not in ('concluida','cancelada'))
     and not exists (select 1 from tarefa_comentarios c where c.tarefa_id = d.tarefa_financeiro_id
                      and c.corpo like '%não conseguiu enviar sozinha%' and c.criado_em > now() - interval '1 minute') then
    raise exception '6 falhou: financeiro não foi avisado na tarefa';
  end if;
  ok := false;
  begin perform fn_viagem_dev_unesco_reservar_auto(d.id, 300);
  exception when others then ok := true; end;
  if not ok then raise exception '6 falhou: 6ª tentativa automática deveria ser recusada'; end if;
  if fin is not null and fn_viagem_dev_unesco_bloqueio(d.id, fin) is not null then
    raise exception '6 falhou: o botão manual deveria continuar liberado ao financeiro';
  end if;
  raise notice '6 ok: 5 falhas ⇒ aviso na tarefa e envio pelo botão';

  -- 7. passagem nunca entra no envio automático
  if exists (select 1 from fn_viagem_dev_unesco_auto_pendentes() t join viagem_devolucoes v on v.id = t where v.componente <> 'diaria') then
    raise exception '7 falhou: passagem na fila automática';
  end if;
  raise notice '7 ok: só diárias vão sozinhas';

  -- 8. cliente não executa as funções do servidor
  if has_function_privilege('authenticated', 'public.fn_viagem_dev_unesco_auto_pendentes()', 'execute')
     or has_function_privilege('authenticated', 'public.fn_viagem_dev_unesco_reservar_auto(uuid,int)', 'execute')
     or has_function_privilege('authenticated', 'public.fn_viagem_dev_unesco_auto_falhou(uuid,text)', 'execute')
     or has_function_privilege('anon', 'public.fn_viagem_dev_unesco_auto_contar()', 'execute') then
    raise exception '8 falhou: permissão de execução aberta demais';
  end if;
  raise notice '8 ok: funções do envio automático só service_role';
end $$;
rollback;

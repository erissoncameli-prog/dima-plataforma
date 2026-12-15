-- Testes de 20261228_viagem_encerrar_sem_passagem (o reembolso da passagem não segura o protocolo).
-- Roda em PRODUÇÃO dentro de transação desfeita (begin … rollback), DEPOIS da migração: usa um protocolo
-- 'nao_realizado' com passagem 'aguardando_unesco' (VGM-2026-021) e um financeiro fora do protocolo.
-- Nada fica gravado (o arquivo "documento da UNESCO" é uma linha falsa em storage.objects, desfeita no fim).
--   uso (SQL Editor ou execute_sql): colar o arquivo inteiro.
begin;
do $$
declare
  pa  viagem_devolucoes%rowtype;
  di  viagem_devolucoes%rowtype;
  p   viagem_protocolos%rowtype;
  fin uuid; r jsonb; ok boolean; v_url text; v_nome text;
begin
  select y.* into pa from viagem_devolucoes y join viagem_protocolos pr on pr.id = y.protocolo_id
   where y.componente = 'passagem' and y.status = 'aguardando_unesco' and pr.situacao = 'nao_realizado'
   order by y.criado_em limit 1;
  if pa.id is null then raise notice 'sem protocolo encerrado com passagem aguardando a UNESCO: testes pulados'; return; end if;
  select * into p from viagem_protocolos where id = pa.protocolo_id;
  select u.id into fin from usuarios u where u.ativo and u.perfil = 'financeiro'
     and fn_usuario_modulo(u.id, 'viagens') and fn_viagem_participa(p.id, u.id) is null limit 1;
  if fin is null then raise exception 'sem financeiro fora do protocolo para testar'; end if;

  -- 1. protocolo encerrado com a passagem ainda aberta
  if p.realizado_em is null then raise exception '1 falhou: protocolo sem data de encerramento'; end if;
  raise notice '1 ok: % encerrado como não realizado com a passagem aguardando a UNESCO', p.numero;

  -- 2. o financeiro pode confirmar a passagem sem ter pedido à UNESCO pelo botão
  perform set_config('request.jwt.claims', json_build_object('sub', fin, 'role', 'authenticated')::text, true);
  update viagem_devolucoes set unesco_enviado_em = null where id = pa.id;
  r := fn_viagem_devolucao_pode_confirmar(pa.id);
  if not coalesce((r->>'pode')::boolean, false) or r ? 'falta_unesco' then
    raise exception '2 falhou: passagem deveria poder ser confirmada sem o envio (%)', r;
  end if;
  raise notice '2 ok: pedir o reembolso à UNESCO é opcional na passagem';

  -- 3. confirmar a passagem depois do encerramento lança a devolução e o protocolo segue encerrado
  v_nome := 'teste-' || gen_random_uuid() || '.pdf';
  insert into storage.objects (bucket_id, name) values ('viagens-arquivos', 'devolucoes/' || p.id || '/' || v_nome);
  v_url := 'https://x/storage/v1/object/public/viagens-arquivos/devolucoes/' || p.id || '/' || v_nome;
  r := fn_viagem_devolucao_confirmar(fin, pa.id, 'reembolso_dinheiro', 1000, null, null, v_url, v_nome,
                                     repeat('a', 64), null, fn_viagem_devolucao_hash(pa.id));
  if r->>'status' <> 'confirmado' or (r->>'protocolo_encerrado')::boolean
     or not exists (select 1 from execucao_financeira where id = (r->>'lancamento_devolucao')::uuid and valor_brl = -1000)
     or (select situacao from viagem_protocolos where id = p.id) <> 'nao_realizado' then
    raise exception '3 falhou: confirmação da passagem com o protocolo encerrado (%)', r;
  end if;
  if exists (select 1 from tarefas where id = pa.tarefa_financeiro_id and status not in ('concluida','cancelada')) then
    raise exception '3 falhou: tarefa do financeiro deveria fechar';
  end if;
  raise notice '3 ok: passagem confirmada depois do encerramento (R$ 1.000 de volta ao TDR, tarefa concluída)';

  -- 4. diária pendente segura o protocolo; passagem pendente não
  select * into di from viagem_devolucoes where protocolo_id = p.id and componente = 'diaria' limit 1;
  if di.id is not null then
    perform set_config('dima.viagem', 'devolucao', true);
    update viagem_protocolos set situacao = 'em_prestacao', realizado_em = null where id = p.id;
    perform set_config('dima.viagem', '', true);
    update viagem_devolucoes set status = 'aguardando_unesco', confirmado_em = null where id = pa.id;
    update viagem_devolucoes set status = 'devolvido' where id = di.id;
    if fn_viagem_encerrar_nao_realizado(p.id, fin) then raise exception '4 falhou: diária pendente deveria segurar'; end if;
    update viagem_devolucoes set status = 'confirmado' where id = di.id;
    if not fn_viagem_encerrar_nao_realizado(p.id, fin) then raise exception '4 falhou: só passagem pendente deveria fechar'; end if;
    raise notice '4 ok: diária pendente segura o protocolo; passagem pendente não';
  end if;

  -- 5. diária continua exigindo o envio à UNESCO antes de confirmar
  if di.id is not null then
    update viagem_devolucoes set status = 'devolvido', unesco_enviado_em = null where id = di.id;
    ok := false;
    begin
      update viagem_devolucoes set status = 'confirmado' where id = di.id;
    exception when others then ok := sqlerrm like 'DEVOLUCAO_SEM_UNESCO%';
    end;
    if not ok then raise exception '5 falhou: diária sem envio à UNESCO deveria ser recusada'; end if;
    raise notice '5 ok: diária segue exigindo o envio à UNESCO';
  end if;

  -- 6. a função de encerrar não é executável pelo cliente
  if has_function_privilege('authenticated', 'public.fn_viagem_encerrar_nao_realizado(uuid,uuid)', 'execute')
     or has_function_privilege('anon', 'public.fn_viagem_encerrar_nao_realizado(uuid,uuid)', 'execute') then
    raise exception '6 falhou: permissão aberta demais';
  end if;
  raise notice '6 ok: encerrar só pelo servidor';
end $$;
rollback;

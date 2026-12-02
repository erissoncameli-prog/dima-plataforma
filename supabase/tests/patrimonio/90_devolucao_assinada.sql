-- Testes do Patrimônio · Fase 8 (devolução assinada com senha, termo de devolução, assinaturas no termo)
-- Continua do estado deixado pelos testes anteriores. Também serve para conferir em produção
-- dentro de begin … rollback (os usuários de teste precisam existir: ver 00_stub.sql).
\set ON_ERROR_STOP 1

create or replace function pg_temp.como(p_uid text) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', case when p_uid = '' then '' else '00000000-0000-0000-0000-0000000000' || p_uid end, false); end $$;
create or replace function pg_temp.deve_falhar(p_sql text, p_trecho text) returns void language plpgsql as $$
begin
  begin execute p_sql;
  exception when others then
    if position(p_trecho in sqlerrm) = 0 then raise exception 'esperava erro com "%", veio: %', p_trecho, sqlerrm; end if;
    return;
  end;
  raise exception 'esperava erro com "%", mas passou: %', p_trecho, p_sql;
end $$;
create or replace function pg_temp.ok(p_cond boolean, p_msg text) returns void language plpgsql as $$
begin if p_cond is distinct from true then raise exception 'FALHOU: %', p_msg; end if; end $$;
create or replace function pg_temp.sede() returns uuid language sql as $$ select id from pat_locais where nome = 'Sede da SEMA/AC' $$;
create or replace function pg_temp.dep() returns uuid language sql as $$ select id from pat_locais where nome = 'Depósito do projeto' $$;
create or replace function pg_temp.u(p text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000000' || p)::uuid $$;
create temp table ctx8 (k text primary key, v uuid);
grant all on ctx8 to authenticated;

-- ── 1. Preparar: um bem em termo de responsabilidade e outro emprestado, os dois com b1 ──
select pg_temp.como('d1');
do $$
declare r jsonb; v_x1 uuid; v_x2 uuid; v_t1 uuid; v_t2 uuid;
begin
  select id into v_x1 from pat_bens where situacao = 'em_estoque' and fn_pat_bem_em_termo(id) is null order by numero limit 1;
  select id into v_x2 from pat_bens where situacao = 'em_estoque' and fn_pat_bem_em_termo(id) is null and id <> v_x1 order by numero limit 1;
  perform pg_temp.ok(v_x1 is not null and v_x2 is not null, 'há dois bens em estoque para o teste');
  r := fn_pat_termo_criar(jsonb_build_object('tipo', 'responsabilidade', 'responsavel_id', pg_temp.u('b1'), 'local_id', pg_temp.sede(),
       'bens', jsonb_build_array(v_x1)));
  v_t1 := (r->>'termo_id')::uuid;
  r := fn_pat_termo_criar(jsonb_build_object('tipo', 'emprestimo', 'responsavel_id', pg_temp.u('b1'), 'local_id', pg_temp.sede(),
       'devolver_ate', current_date + 10, 'bens', jsonb_build_array(v_x2)));
  v_t2 := (r->>'termo_id')::uuid;
  perform fn_pat_termo_decidir(pg_temp.u('b1'), v_t1, 'aceitar', null, fn_pat_termo_hash(v_t1), '10.0.0.1', 'teste');
  perform fn_pat_termo_decidir(pg_temp.u('b1'), v_t2, 'aceitar', null, fn_pat_termo_hash(v_t2), '10.0.0.1', 'teste');
  insert into ctx8 values ('x1', v_x1), ('x2', v_x2), ('t1', v_t1), ('t2', v_t2);
  perform pg_temp.ok((select count(*) from pat_bens where id in (v_x1, v_x2) and responsavel_id = pg_temp.u('b1')) = 2, 'bens com b1');
end $$;

-- ── 2. Assinaturas no detalhe do termo ──────────────────────────────────────
do $$
declare r jsonb := fn_pat_termo_detalhe((select v from ctx8 where k = 't1'));
begin
  perform pg_temp.ok(r->>'criado_por' = pg_temp.u('d1')::text and r->>'hash_aceito' is not null, 'termo traz quem emitiu e o hash do aceite');
  perform pg_temp.ok(jsonb_array_length(r->'devolucoes') = 0, 'ainda sem devolução');
end $$;

-- ── 3. Recusas ──────────────────────────────────────────────────────────────
select pg_temp.ok(not has_function_privilege('authenticated', 'public.fn_pat_devolucao_assinar(uuid,jsonb,text,text)', 'execute'), 'tela não assina sem a Edge Function');
select pg_temp.ok(not has_function_privilege('authenticated', 'public.fn_pat_devolver(jsonb)', 'execute'), 'devolução sem senha saiu da tela');
select pg_temp.ok(not has_function_privilege('anon', 'public.fn_pat_devolucao_detalhe(uuid)', 'execute'), 'anon não lê termo de devolução');
select pg_temp.ok(not has_column_privilege('authenticated', 'public.pat_devolucoes', 'assinatura_ip', 'select'), 'IP de quem assinou não sai para a tela');
select pg_temp.ok(has_column_privilege('authenticated', 'public.pat_devolucoes', 'hash', 'select'), 'hash legível');
do $$
declare v_x1 uuid := (select v from ctx8 where k = 'x1');
  it jsonb := jsonb_build_array(jsonb_build_object('bem_id', (select v from ctx8 where k = 'x1'), 'responsavel_id', pg_temp.u('b1'), 'condicao', 'bom'));
begin
  -- técnico comum não recebe devolução
  perform pg_temp.deve_falhar(format('select fn_pat_devolucao_assinar(%L, %L)', pg_temp.u('b1'),
    jsonb_build_object('local_id', pg_temp.dep(), 'itens', it)), 'PAT_SEM_PERMISSAO');
  -- coordenação sem o módulo do catálogo também não
  perform pg_temp.deve_falhar(format('select fn_pat_devolucao_assinar(%L, %L)', pg_temp.u('c1'),
    jsonb_build_object('local_id', pg_temp.dep(), 'itens', it)), 'PAT_SEM_PERMISSAO');
  -- quem devolve não assina a própria devolução
  perform pg_temp.deve_falhar(format('select fn_pat_devolucao_assinar(%L, %L)', pg_temp.u('d1'),
    jsonb_build_object('local_id', pg_temp.dep(), 'itens', jsonb_build_array(jsonb_build_object('bem_id', v_x1, 'responsavel_id', pg_temp.u('d1'))))), 'PAT_SEGREGACAO');
  -- a tela mostrou outra pessoa com o bem
  perform pg_temp.deve_falhar(format('select fn_pat_devolucao_assinar(%L, %L)', pg_temp.u('d1'),
    jsonb_build_object('local_id', pg_temp.dep(), 'itens', jsonb_build_array(jsonb_build_object('bem_id', v_x1, 'responsavel_id', pg_temp.u('f1'))))), 'DOCUMENTO_ALTERADO');
  perform pg_temp.deve_falhar(format('select fn_pat_devolucao_assinar(%L, %L)', pg_temp.u('d1'),
    jsonb_build_object('local_id', pg_temp.dep(), 'itens', jsonb_build_array(jsonb_build_object('bem_id', v_x1)))), 'com quem estava');
  perform pg_temp.deve_falhar(format('select fn_pat_devolucao_assinar(%L, %L)', pg_temp.u('d1'),
    jsonb_build_object('local_id', pg_temp.dep(), 'data', current_date + 1, 'itens', it)), 'futuro');
  perform pg_temp.deve_falhar(format('select fn_pat_devolucao_assinar(%L, %L)', pg_temp.u('d1'),
    jsonb_build_object('local_id', pg_temp.dep(), 'itens', it || it)), 'repetido');
  perform pg_temp.deve_falhar(format('select fn_pat_devolucao_assinar(%L, %L)', pg_temp.u('d1'),
    jsonb_build_object('itens', it)), 'local');
  perform pg_temp.ok((select responsavel_id from pat_bens where id = v_x1) = pg_temp.u('b1'), 'nada mudou com as recusas');
end $$;

-- ── 4. Devolução assinada ───────────────────────────────────────────────────
do $$
declare r jsonb; v_dev uuid; v_x1 uuid := (select v from ctx8 where k = 'x1'); v_x2 uuid := (select v from ctx8 where k = 'x2');
  v_t1 uuid := (select v from ctx8 where k = 't1'); v_t2 uuid := (select v from ctx8 where k = 't2');
begin
  r := fn_pat_devolucao_assinar(pg_temp.u('d1'), jsonb_build_object('local_id', pg_temp.dep(), 'observacao', 'Voltou sem a capa',
       'itens', jsonb_build_array(
         jsonb_build_object('bem_id', v_x1, 'responsavel_id', pg_temp.u('b1'), 'condicao', 'regular'),
         jsonb_build_object('bem_id', v_x2, 'responsavel_id', pg_temp.u('b1')))), '10.0.0.2', 'navegador de teste');
  perform pg_temp.ok((r->>'devolvidos')::int = 2 and jsonb_array_length(r->'devolucoes') = 1, 'um termo de devolução para a pessoa, com 2 bens');
  v_dev := (r->'devolucoes'->0->>'id')::uuid;
  insert into ctx8 values ('dev', v_dev);
  perform pg_temp.ok(r->'devolucoes'->0->>'numero' like 'TD-%', 'número TD-');
  perform pg_temp.ok((select count(*) from pat_bens where id in (v_x1, v_x2) and responsavel_id is null and situacao = 'em_estoque' and local_id = pg_temp.dep()) = 2, 'bens no estoque');
  perform pg_temp.ok((select condicao from pat_bens where id = v_x1) = 'regular', 'condição da volta');
  perform pg_temp.ok((select hash <> '-' and hash = fn_pat_devolucao_hash(id) and recebido_por = pg_temp.u('d1') and devolvido_por = pg_temp.u('b1')
                        and assinatura_ip = '10.0.0.2' from pat_devolucoes where id = v_dev), 'hash, quem recebeu, quem devolveu e IP gravados');
  perform pg_temp.ok((select count(*) from pat_devolucao_itens where devolucao_id = v_dev and termo_id is not null) = 2, 'itens ligados aos termos');
  perform pg_temp.ok((select devolvido_em is not null from pat_termos where id = v_t1), 'termo de uso contínuo encerrado pela devolução');
  perform pg_temp.ok((select devolvido_em is not null from pat_termos where id = v_t2), 'empréstimo encerrado');
  perform pg_temp.ok((select t.status from pat_termos x join tarefas t on t.id = x.tarefa_devolucao_id where x.id = v_t2) = 'concluida', 'tarefa de devolver concluída');
  perform pg_temp.ok((select count(*) from pat_eventos where tipo = 'devolucao' and detalhes->>'devolucao_id' = v_dev::text and registrado_por = pg_temp.u('d1')) = 2, 'eventos com o TD');
  perform pg_temp.ok(exists (select 1 from notificacoes where usuario_id = pg_temp.u('b1') and link = 'patrimonio.html?devolucao=' || v_dev), 'quem devolveu foi avisado');
end $$;

-- ── 5. Imutável ─────────────────────────────────────────────────────────────
select pg_temp.deve_falhar(format($q$ update pat_devolucoes set observacao = 'mudei' where id = %L $q$, (select v from ctx8 where k = 'dev')), 'PAT_DEVOLUCAO_PROTEGIDA');
select pg_temp.deve_falhar(format($q$ update pat_devolucao_itens set condicao_para = 'bom' where devolucao_id = %L $q$, (select v from ctx8 where k = 'dev')), 'PAT_DEVOLUCAO_PROTEGIDA');
select pg_temp.deve_falhar(format($q$ update pat_devolucoes set hash = 'x' where id = %L $q$, (select v from ctx8 where k = 'dev')), 'PAT_DEVOLUCAO_PROTEGIDA');

-- ── 6. Leitura ──────────────────────────────────────────────────────────────
select pg_temp.como('b1');
do $$
declare r jsonb := fn_pat_devolucao_detalhe((select v from ctx8 where k = 'dev'));
begin
  perform pg_temp.ok(r is not null and (r->>'integro')::boolean and jsonb_array_length(r->'bens') = 2, 'quem devolveu lê o termo de devolução, íntegro');
  perform pg_temp.ok(not r ? 'assinatura_ip', 'IP não sai no detalhe');
  perform pg_temp.ok(exists (select 1 from jsonb_array_elements(fn_pat_devolucoes()) d where d->>'id' = (select v from ctx8 where k = 'dev')::text), 'aparece na lista de quem devolveu');
end $$;
select pg_temp.como('e1');
select pg_temp.ok(fn_pat_devolucao_detalhe((select v from ctx8 where k = 'dev')) is null, 'consultor externo sem vínculo não lê');
select pg_temp.ok(jsonb_array_length(fn_pat_devolucoes()) = 0, 'lista vazia para quem não tem vínculo');
select pg_temp.como('d1');
select pg_temp.ok(jsonb_array_length(fn_pat_termo_detalhe((select v from ctx8 where k = 't1'))->'devolucoes') = 1, 'termo mostra a devolução que o encerrou');
select pg_temp.ok((fn_pat_termo_detalhe((select v from ctx8 where k = 't1'))->'bens'->0->>'devolucao') is not null, 'bem do termo aponta o TD');
select pg_temp.ok(fn_pat_devolucao_hash((select v from ctx8 where k = 'dev')) = (select hash from pat_devolucoes where id = (select v from ctx8 where k = 'dev')), 'hash reconferível');

-- ── 7. Auditor ──────────────────────────────────────────────────────────────
do $$
declare v_x1 uuid := (select v from ctx8 where k = 'x1');
begin
  -- devolução sem termo assinado depois da primeira assinada (simula registro por fora)
  perform set_config('dima.pat_evento', '1', true);
  insert into pat_eventos (bem_id, tipo, dt_evento, detalhes, registrado_por, registrado_em)
  values (v_x1, 'devolucao', current_date, '{}'::jsonb, pg_temp.u('d1'), now() + interval '1 second');
  perform set_config('dima.pat_evento', '', true);
  perform pg_temp.ok(exists (select 1 from fn_auditoria_patrimonio() where severidade = 'alto' and titulo like '%sem termo de devolução assinado%'), 'auditor aponta devolução sem assinatura');
end $$;
\echo 'Patrimônio (fase 8 — devolução assinada): todos os testes passaram.'

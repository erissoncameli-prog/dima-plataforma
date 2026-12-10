-- Coeditores do ciclo (migração 20261223). Roda depois de 40_testes_editar_ciclo.sql:
-- c1 ('Pulso do time técnico', 6 respostas) e c2 ('Pré-workshop', 0 respostas), ambos de tec0 (…010).
create function pg_temp.como(p_uid text, p_role text) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', coalesce(p_uid, ''), false); execute 'set role ' || p_role; end $$;
create function pg_temp.falha(p_sql text, p_erro text) returns void language plpgsql as $$
begin
  begin execute p_sql;
  exception when others then
    if sqlerrm like '%' || p_erro || '%' then return; end if;
    raise exception 'esperava %, veio %', p_erro, sqlerrm;
  end;
  raise exception 'esperava erro % e passou: %', p_erro, p_sql;
end $$;
grant execute on all functions in schema pg_temp to anon, authenticated;

select id as c1 from public.pulso_ciclos where titulo = 'Pulso do time técnico' \gset
select id as c2 from public.pulso_ciclos where titulo = 'Pré-workshop' \gset
set t.c1 = :'c1'; set t.c2 = :'c2';
\set tec0 '00000000-0000-0000-0000-000000000010'
\set tec1 '00000000-0000-0000-0000-000000000011'
\set tec2 '00000000-0000-0000-0000-000000000012'
\set tec3 '00000000-0000-0000-0000-000000000013'

-- 1. antes: tec1 não vê nem edita o c2
select pg_temp.como(:'tec1', 'authenticated');
select pg_temp.falha($q$select public.fn_pulso_alterar(current_setting('t.c2')::uuid, '{"limite_convidados":12}')$q$, 'pulso:sem_permissao');
select pg_temp.falha($q$select public.fn_pulso_resultado(current_setting('t.c2')::uuid)$q$, 'pulso:sem_permissao');
reset role;

-- 2. criador inclui tec1; validações
select pg_temp.como(:'tec0', 'authenticated');
do $$ declare r jsonb := public.fn_pulso_editores_salvar(current_setting('t.c2')::uuid, array['00000000-0000-0000-0000-000000000011']::uuid[]); begin
  if jsonb_array_length(r->'editores') <> 1 or not (r->>'pode_gerir')::boolean then raise exception 'incluir: %', r; end if;
end $$;
select pg_temp.falha($q$select public.fn_pulso_editores_salvar(current_setting('t.c2')::uuid, array['00000000-0000-0000-0000-000000000010']::uuid[])$q$, 'pulso:editor_criador');
select pg_temp.falha($q$select public.fn_pulso_editores_salvar(current_setting('t.c2')::uuid, array['00000000-0000-0000-0000-000000000009']::uuid[])$q$, 'pulso:editor_inativo');
select pg_temp.falha($q$select public.fn_pulso_editores_salvar(current_setting('t.c2')::uuid, array[
  '00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000003',
  '00000000-0000-0000-0000-000000000011','00000000-0000-0000-0000-000000000012','00000000-0000-0000-0000-000000000013']::uuid[])$q$, 'pulso:editores_limite');
reset role;
do $$ begin
  if (select count(*) from public.notificacoes where usuario_id = '00000000-0000-0000-0000-000000000011'
        and entidade_id = current_setting('t.c2')::uuid and tipo = 'tarefa_observador') <> 1 then raise exception 'aviso ao coeditor'; end if;
end $$;

-- 3. coeditor: vê como "meu", edita até a 1ª resposta, não gere coeditores
select pg_temp.como(:'tec1', 'authenticated');
do $$ declare l jsonb := public.fn_pulso_ciclos(); x jsonb; begin
  select v into x from jsonb_array_elements(l) v where v->>'id' = current_setting('t.c2');
  if x is null or not (x->>'meu')::boolean or not (x->>'coeditor')::boolean or (x->>'criador')::boolean then raise exception 'lista do coeditor: %', x; end if;
  if not (public.fn_pulso_resultado(current_setting('t.c2')::uuid)->>'pode_editar_perguntas')::boolean then raise exception 'coeditor edita perguntas'; end if;
end $$;
select public.fn_pulso_alterar(:'c2', '{"limite_convidados":12}');
select public.fn_pulso_alterar(:'c2', '{"status":"encerrado"}');
select public.fn_pulso_alterar(:'c2', '{"status":"aberto"}');
select pg_temp.falha($q$select public.fn_pulso_editores_salvar(current_setting('t.c2')::uuid, array['00000000-0000-0000-0000-000000000012']::uuid[])$q$, 'pulso:sem_permissao');
do $$ begin
  if jsonb_array_length(public.fn_pulso_editores(current_setting('t.c2')::uuid)->'editores') <> 1 then raise exception 'coeditor lê a lista'; end if;
  if (public.fn_pulso_editores(current_setting('t.c2')::uuid)->>'pode_gerir')::boolean then raise exception 'coeditor não gere'; end if;
end $$;
reset role;
do $$ begin
  if (select limite_convidados from public.pulso_ciclos where id = current_setting('t.c2')::uuid) <> 12 then raise exception 'edição do coeditor'; end if;
end $$;

-- 4. outra pessoa continua de fora
select pg_temp.como(:'tec2', 'authenticated');
select pg_temp.falha($q$select public.fn_pulso_alterar(current_setting('t.c2')::uuid, '{"limite_convidados":3}')$q$, 'pulso:sem_permissao');
select pg_temp.falha($q$select public.fn_pulso_editores(current_setting('t.c2')::uuid)$q$, 'pulso:sem_permissao');
reset role;

-- 5. super_admin gere coeditores (mas continua sem editar o ciclo)
select pg_temp.como('00000000-0000-0000-0000-000000000001', 'authenticated');
select jsonb_array_length(public.fn_pulso_editores_salvar(:'c2', array[:'tec1', :'tec2']::uuid[])->'editores') = 2 as ok_admin;
select pg_temp.falha($q$select public.fn_pulso_alterar(current_setting('t.c2')::uuid, '{"limite_convidados":3}')$q$, 'pulso:sem_permissao');
reset role;

-- 6. tirar e incluir de novo: nada se apaga
select pg_temp.como(:'tec0', 'authenticated');
select public.fn_pulso_editores_salvar(:'c2', array[:'tec2']::uuid[]) is not null;
reset role;
select pg_temp.como(:'tec1', 'authenticated');
select pg_temp.falha($q$select public.fn_pulso_alterar(current_setting('t.c2')::uuid, '{"limite_convidados":7}')$q$, 'pulso:sem_permissao');
reset role;
select pg_temp.como(:'tec0', 'authenticated');
select public.fn_pulso_editores_salvar(:'c2', array[:'tec1', :'tec2']::uuid[]) is not null;
reset role;
do $$ begin
  if (select count(*) from public.pulso_ciclo_editores where ciclo_id = current_setting('t.c2')::uuid
        and usuario_id = '00000000-0000-0000-0000-000000000011') <> 2 then raise exception 'histórico do coeditor'; end if;
  if (select count(*) from public.pulso_ciclo_editores where ciclo_id = current_setting('t.c2')::uuid
        and usuario_id = '00000000-0000-0000-0000-000000000011' and not ativo and removido_por is not null) <> 1 then raise exception 'remoção registrada'; end if;
end $$;

-- 7. ciclo com respostas: coeditor vê e exporta, mas a configuração segue travada
select pg_temp.como(:'tec0', 'authenticated');
select public.fn_pulso_editores_salvar(:'c1', array[:'tec3']::uuid[]) is not null;
reset role;
select pg_temp.como(:'tec3', 'authenticated');
select (public.fn_pulso_resultado(:'c1')->>'n')::int = 6 as ok_resultado;
select public.fn_pulso_exportar(:'c1', 'xlsx') is not null as ok_exportar;
select pg_temp.falha($q$select public.fn_pulso_alterar(current_setting('t.c1')::uuid, '{"limite_convidados":3}')$q$, 'pulso:ciclo_travado');
select pg_temp.falha($q$select public.fn_pulso_salvar_perguntas(current_setting('t.c1')::uuid, '[]')$q$, 'pulso:perguntas_travadas');
reset role;

-- 8. sem acesso direto à tabela; anon não executa
select pg_temp.como(:'tec0', 'authenticated');
select pg_temp.falha('select * from public.pulso_ciclo_editores', 'permission denied');
reset role;
select pg_temp.como(null, 'anon');
select pg_temp.falha($q$select public.fn_pulso_editores_salvar(current_setting('t.c2')::uuid, '{}')$q$, 'permission denied');
reset role;

select 'pulso: coeditores OK' as resultado;

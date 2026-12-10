-- Editar o ciclo até a 1ª resposta (migração 20261222). Roda depois de 30_testes_exportacao.sql:
-- c1 ('Pulso do time técnico', 6 respostas) e c2 ('Pulso do time técnico 2', 0 respostas), ambos de tec1.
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
select id as c2 from public.pulso_ciclos where titulo = 'Pulso do time técnico 2' \gset
set t.c1 = :'c1'; set t.c2 = :'c2';

-- 1. dono, sem resposta: corrige título, convidados, limite e prazo
select pg_temp.como('00000000-0000-0000-0000-000000000010', 'authenticated');
select public.fn_pulso_alterar(:'c2', '{"titulo":"  Pré-workshop  ","aceita_convidados":true,"limite_convidados":40,"fecha_em":"2030-01-01T12:00:00Z"}');
reset role;
do $$ declare c public.pulso_ciclos; begin
  select * into c from public.pulso_ciclos where id = current_setting('t.c2')::uuid;
  if c.titulo <> 'Pré-workshop' or c.limite_convidados <> 40 or not c.aceita_convidados or c.fecha_em <> '2030-01-01T12:00:00Z' then
    raise exception 'edição não gravou: %', row_to_json(c); end if;
end $$;
-- limite vazio = sem limite; sem prazo
select pg_temp.como('00000000-0000-0000-0000-000000000010', 'authenticated');
select public.fn_pulso_alterar(:'c2', '{"limite_convidados":null,"fecha_em":null}');
reset role;
do $$ begin
  if (select limite_convidados is not null or fecha_em is not null from public.pulso_ciclos where id = current_setting('t.c2')::uuid) then
    raise exception 'limpar limite/prazo'; end if;
end $$;
-- validações
select pg_temp.como('00000000-0000-0000-0000-000000000010', 'authenticated');
select pg_temp.falha($q$select public.fn_pulso_alterar(current_setting('t.c2')::uuid, '{"limite_convidados":0}')$q$, 'pulso:limite_invalido');
select pg_temp.falha($q$select public.fn_pulso_alterar(current_setting('t.c2')::uuid, '{"titulo":"ab"}')$q$, 'pulso:titulo_invalido');
select pg_temp.falha($q$select public.fn_pulso_alterar(current_setting('t.c2')::uuid, '{"status":"apagado"}')$q$, 'pulso:status_invalido');
-- 2. dono, com respostas: só encerrar/reabrir
select pg_temp.falha($q$select public.fn_pulso_alterar(current_setting('t.c1')::uuid, '{"limite_convidados":10}')$q$, 'pulso:ciclo_travado');
select pg_temp.falha($q$select public.fn_pulso_alterar(current_setting('t.c1')::uuid, '{"titulo":"Outro nome"}')$q$, 'pulso:ciclo_travado');
select public.fn_pulso_alterar(:'c1', '{"status":"encerrado"}');
select public.fn_pulso_alterar(:'c1', '{"status":"aberto"}');
reset role;

-- 3. outra pessoa não edita; super_admin só encerra/reabre
select pg_temp.como('00000000-0000-0000-0000-000000000011', 'authenticated');
select pg_temp.falha($q$select public.fn_pulso_alterar(current_setting('t.c2')::uuid, '{"limite_convidados":5}')$q$, 'pulso:sem_permissao');
reset role;
select pg_temp.como('00000000-0000-0000-0000-000000000001', 'authenticated');
select pg_temp.falha($q$select public.fn_pulso_alterar(current_setting('t.c2')::uuid, '{"limite_convidados":5}')$q$, 'pulso:sem_permissao');
select public.fn_pulso_alterar(:'c2', '{"status":"encerrado"}');
select public.fn_pulso_alterar(:'c2', '{"status":"aberto"}');
reset role;

select 'pulso: editar ciclo OK' as resultado;

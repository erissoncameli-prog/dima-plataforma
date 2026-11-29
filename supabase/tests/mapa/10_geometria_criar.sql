-- Testes da migração 20261129_mapa_geometria_criar.sql. Rodar no banco DENTRO de uma transação desfeita:
--   begin; <migração>; <este arquivo>; select * from zz_teste_mapa order by passo; rollback;
-- Escolhe sozinho um super_admin/coordenação ativo e um técnico ativo (não usa ids fixos).
-- Cada passo grava ok/detalhe em zz_teste_mapa (some com o rollback).
create table public.zz_teste_mapa (passo int, ok boolean, detalhe text);
grant all on public.zz_teste_mapa to authenticated;
create table public.zz_teste_mapa_ids as
  select (select id from usuarios where ativo and perfil in ('super_admin','coordenacao') order by perfil desc, nome_completo limit 1) as editor,
         (select id from usuarios where ativo and perfil = 'tecnico' order by nome_completo limit 1) as tecnico;
grant all on public.zz_teste_mapa_ids to authenticated;
-- confirmações de senha emitidas como a Edge Function mapa-confirmar faria (service_role)
alter table public.zz_teste_mapa_ids add column c1 uuid, add column c2 uuid, add column c3 uuid, add column c4 uuid, add column ct uuid;
update public.zz_teste_mapa_ids set
  c1 = fn_mapa_confirmacao_emitir(editor, 'criar'), c2 = fn_mapa_confirmacao_emitir(editor, 'criar'),
  c3 = fn_mapa_confirmacao_emitir(editor, 'criar'), c4 = fn_mapa_confirmacao_emitir(editor, 'editar'),
  ct = case when tecnico is not null then fn_mapa_confirmacao_emitir(tecnico, 'criar') end;

-- 1. anon não executa
insert into zz_teste_mapa select 1, not has_function_privilege('anon', 'public.fn_mapa_geometria_criar(uuid, text, jsonb, jsonb, text, jsonb)', 'execute'), 'anon sem EXECUTE';

set local role authenticated;
do $$ declare e uuid; begin select editor into e from zz_teste_mapa_ids; perform set_config('request.jwt.claims', json_build_object('sub', e, 'role', 'authenticated')::text, true); end $$;

-- 2. editor cria a área (3 vértices); o registro em mapa_pontos_log é conferido no passo 9 (só super_admin lê a tabela)
do $$ declare c uuid; n int; begin
  select c1 into c from zz_teste_mapa_ids;
  perform fn_mapa_geometria_criar(c, 'poligono', '{"nome_local":"ZZ teste área","apa":"Igarapé São Francisco","tipo_atividade":"Teste"}',
    '[{"lat":-9.95,"lng":-67.80},{"lat":-9.95,"lng":-67.79},{"lat":-9.96,"lng":-67.795}]', null, '[]');
  select count(*) into n from produto_pontos_mapa where geometry_group = 'ZZ teste área' and geometry_type = 'poligono';
  insert into zz_teste_mapa values (2, n = 3, 'vértices ' || n);
exception when others then insert into zz_teste_mapa values (2, false, sqlerrm); end $$;

-- 3. a mesma confirmação não vale duas vezes
do $$ declare c uuid; begin
  select c1 into c from zz_teste_mapa_ids;
  perform fn_mapa_geometria_criar(c, 'poligono', '{"nome_local":"ZZ outra","apa":"Igarapé São Francisco"}',
    '[{"lat":-9.95,"lng":-67.80},{"lat":-9.95,"lng":-67.79},{"lat":-9.96,"lng":-67.795}]', null, '[]');
  insert into zz_teste_mapa values (3, false, 'passou');
exception when others then insert into zz_teste_mapa values (3, sqlerrm like 'MAPA_SENHA_NAO_CONFIRMADA%', sqlerrm); end $$;

-- 4. nome repetido (mesmo tipo) é recusado — e a confirmação não é gasta
do $$ declare c uuid; begin
  select c2 into c from zz_teste_mapa_ids;
  perform fn_mapa_geometria_criar(c, 'poligono', '{"nome_local":"ZZ teste área","apa":"Igarapé São Francisco"}',
    '[{"lat":-9.95,"lng":-67.80},{"lat":-9.95,"lng":-67.79},{"lat":-9.96,"lng":-67.795}]', null, '[]');
  insert into zz_teste_mapa values (4, false, 'passou');
exception when others then insert into zz_teste_mapa values (4, sqlerrm like 'MAPA_NOME_EM_USO%', sqlerrm); end $$;

-- 5. área com 2 vértices é recusada
do $$ declare c uuid; begin
  select c2 into c from zz_teste_mapa_ids;
  perform fn_mapa_geometria_criar(c, 'poligono', '{"nome_local":"ZZ dois","apa":"Igarapé São Francisco"}',
    '[{"lat":-9.95,"lng":-67.80},{"lat":-9.95,"lng":-67.79}]', null, '[]');
  insert into zz_teste_mapa values (5, false, 'passou');
exception when others then insert into zz_teste_mapa values (5, sqlerrm like 'MAPA_VERTICES_INSUFICIENTES%', sqlerrm); end $$;

-- 6. confirmação de outra ação ('editar') não serve para criar
do $$ declare c uuid; begin
  select c4 into c from zz_teste_mapa_ids;
  perform fn_mapa_geometria_criar(c, 'trilha', '{"nome_local":"ZZ trilha x","apa":"Igarapé São Francisco"}',
    '[{"lat":-9.95,"lng":-67.80},{"lat":-9.95,"lng":-67.79}]', null, '[]');
  insert into zz_teste_mapa values (6, false, 'passou');
exception when others then insert into zz_teste_mapa values (6, sqlerrm like 'MAPA_SENHA_NAO_CONFIRMADA%', sqlerrm); end $$;

-- 7. trilha com vídeo e foto: metadado e foto gravados; foto fora de https é ignorada
do $$ declare c uuid; nv int; nf int; begin
  select c2 into c from zz_teste_mapa_ids;
  perform fn_mapa_geometria_criar(c, 'trilha', '{"nome_local":"ZZ teste trilha","apa":"Lago do Amapá"}',
    '[{"lat":-9.95,"lng":-67.80},{"lat":-9.951,"lng":-67.79}]', 'https://www.youtube.com/watch?v=teste',
    '["https://exemplo.org/a.jpg","javascript:alert(1)"]');
  select count(*) into nv from trilha_metadata where geometry_group = 'ZZ teste trilha' and video_url like 'https://www.youtube.com/%';
  select count(*) into nf from geometria_fotos where geometry_group = 'ZZ teste trilha' and geometry_type = 'trilha';
  insert into zz_teste_mapa values (7, nv = 1 and nf = 1, 'vídeo ' || nv || ', fotos ' || nf);
exception when others then insert into zz_teste_mapa values (7, false, sqlerrm); end $$;

-- 8. técnico (sem ser editor do mapa) não cria
do $$ declare t uuid; c uuid; begin
  select tecnico, ct into t, c from zz_teste_mapa_ids;
  if t is null then insert into zz_teste_mapa values (8, true, 'sem técnico ativo para testar'); return; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', t, 'role', 'authenticated')::text, true);
  perform fn_mapa_geometria_criar(c, 'poligono', '{"nome_local":"ZZ técnico","apa":"Igarapé São Francisco"}',
    '[{"lat":-9.95,"lng":-67.80},{"lat":-9.95,"lng":-67.79},{"lat":-9.96,"lng":-67.795}]', null, '[]');
  insert into zz_teste_mapa values (8, false, 'passou');
exception when others then insert into zz_teste_mapa values (8, sqlerrm like 'MAPA_SEM_PERMISSAO%', sqlerrm); end $$;
reset role;

-- 9. o banco registrou as duas criações (área e trilha) em nome do editor
insert into zz_teste_mapa
  select 9, count(*) = 2 and bool_and(l.usuario_id = i.editor), 'registros criar: ' || count(*)
    from mapa_pontos_log l, zz_teste_mapa_ids i
   where l.acao = 'criar' and l.geometry_group in ('ZZ teste área', 'ZZ teste trilha');

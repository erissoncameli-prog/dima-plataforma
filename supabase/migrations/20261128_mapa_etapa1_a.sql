-- 20261128_mapa_etapa1_a.sql — Mapa Interativo, etapa 1 da migração do SIGUC (docs/mapa/inventario-siguc.md)
--
-- Parte A (sem apagar nada; vai pelo apply_migration). A parte B, que troca o
-- salvar/excluir de polígono e trilha e fecha a gravação direta, está em
-- 20261128_mapa_etapa1_b_sql_editor.sql (apaga linhas dentro das funções).
--
-- J2  Senha de confirmação do mapa conferida NO SERVIDOR. Antes a tela chamava
--     signInWithPassword (senha conferida no navegador, sem bloqueio por
--     tentativas, e o registro em mapa_pontos_log era gravado pela própria tela).
--     Agora: Edge Function `mapa-confirmar` confere a senha (bloqueio do
--     remanejamento) e emite uma confirmação de uso único (5 min) em
--     mapa_confirmacoes; as funções de gravação a consomem e gravam o registro.
-- J5  CAR: o nome do proprietário (car_dados_locais, 53 mil imóveis) era lido
--     direto por qualquer pessoa logada, sem registro. Agora só pela função
--     fn_car_dados_imovel (módulo Mapa), com uma linha em mapa_dados_pessoais_acessos.
-- G5  Camada enviada ao mapa (apa_demarcacoes): campo de dado pessoal (CPF/CNPJ,
--     ocupante, proprietário, detentor, titular, telefone…) sai do GeoJSON
--     baixado pelo navegador para apa_demarcacoes_dados_pessoais (sem policy);
--     a feição fica só com `_dima_pid`. Leitura por fn_mapa_camada_dados_pessoais
--     (super_admin/coordenação com o módulo), documento mascarado, acesso registrado.
--     Padrão da migração 367 do SIGUC (mesmo autor). Hoje nenhuma camada tem esses
--     campos (conferido em 28/11/2026): é prevenção para as próximas.
-- ROPA TRAT-010 (CAR) e TRAT-011 (camadas).

-- ── J2. Confirmação por senha ──────────────────────────────────────────
create table if not exists public.mapa_confirmacoes (
  id          uuid primary key default gen_random_uuid(),
  usuario_id  uuid not null references public.usuarios(id),
  acao        text not null check (acao in ('criar','editar','excluir')),
  criado_em   timestamptz not null default now(),
  expira_em   timestamptz not null default now() + interval '5 minutes',
  usado_em    timestamptz
);
alter table public.mapa_confirmacoes enable row level security;
revoke all on public.mapa_confirmacoes from public, anon, authenticated;
comment on table public.mapa_confirmacoes is
  'Confirmação por senha do Mapa Interativo (uso único, 5 min). Emitida só pela Edge Function mapa-confirmar (fn_mapa_confirmacao_emitir, service_role); consumida pelas funções de gravação do mapa.';

create or replace function public.fn_mapa_confirmacao_emitir(p_usuario_id uuid, p_acao text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  if p_acao is null or p_acao not in ('criar','editar','excluir') then
    raise exception 'MAPA_ACAO_INVALIDA';
  end if;
  if not exists (select 1 from public.usuarios where id = p_usuario_id and ativo) then
    raise exception 'MAPA_USUARIO_INATIVO' using errcode = '42501';
  end if;
  insert into public.mapa_confirmacoes (usuario_id, acao) values (p_usuario_id, p_acao) returning id into v;
  return v;
end $$;
revoke all on function public.fn_mapa_confirmacao_emitir(uuid, text) from public, anon, authenticated;
grant execute on function public.fn_mapa_confirmacao_emitir(uuid, text) to service_role;

-- Consome a confirmação de quem chama (auth.uid()). Só outras funções a chamam.
create or replace function public.fn_mapa_usar_confirmacao(p_conf uuid, p_acao text)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.mapa_confirmacoes set usado_em = now()
   where id = p_conf and usuario_id = auth.uid() and acao = p_acao
     and usado_em is null and expira_em > now();
  if not found then
    raise exception 'MAPA_SENHA_NAO_CONFIRMADA' using errcode = '42501',
      hint = 'Confirme a senha de novo (a confirmação vale 5 minutos e uma gravação).';
  end if;
end $$;
revoke all on function public.fn_mapa_usar_confirmacao(uuid, text) from public, anon, authenticated;

-- Registro em mapa_pontos_log gravado pelo banco (quem = auth.uid()).
create or replace function public.fn_mapa_log(p_acao text, p_antes jsonb, p_depois jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare r jsonb := coalesce(p_depois, p_antes, '{}'::jsonb); u record;
begin
  select id, nome_completo, email into u from public.usuarios where id = auth.uid();
  insert into public.mapa_pontos_log (usuario_id, usuario_nome, usuario_email, acao, ponto_id, ponto_nome,
    geometry_type, geometry_group, apa, tipo_atividade, dados_antes, dados_depois)
  values (u.id, u.nome_completo, u.email, p_acao,
    case when coalesce(r->>'geometry_type','ponto') = 'ponto' then nullif(r->>'id','')::uuid end,
    coalesce(r->>'nome_local', r->>'geometry_group'),
    coalesce(r->>'geometry_type','ponto'), r->>'geometry_group', r->>'apa', r->>'tipo_atividade',
    p_antes, p_depois);
end $$;
revoke all on function public.fn_mapa_log(text, jsonb, jsonb) from public, anon, authenticated;

-- Criar ou editar um PONTO (polígono e trilha: parte B).
create or replace function public.fn_mapa_ponto_salvar(p_conf uuid, p_id uuid, p_dados jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_ant  public.produto_pontos_mapa;
  v_id   uuid;
  v_nome text := btrim(coalesce(p_dados->>'nome_local', ''));
  v_apa  text := btrim(coalesce(p_dados->>'apa', ''));
  v_lat  double precision;
  v_lng  double precision;
begin
  if auth.uid() is null then raise exception 'Sem sessão válida.' using errcode = '42501'; end if;
  if v_nome = '' or v_apa = '' then raise exception 'MAPA_DADOS_INCOMPLETOS'; end if;
  begin
    v_lat := (p_dados->>'lat')::double precision;
    v_lng := (p_dados->>'lng')::double precision;
  exception when others then raise exception 'MAPA_COORDENADA_INVALIDA';
  end;
  if v_lat is null or v_lng is null or v_lat not between -90 and 90 or v_lng not between -180 and 180 then
    raise exception 'MAPA_COORDENADA_INVALIDA';
  end if;

  if p_id is null then
    if not coalesce(public.fn_mapa_pode_editar(null), false) then
      raise exception 'MAPA_SEM_PERMISSAO' using errcode = '42501';
    end if;
    perform public.fn_mapa_usar_confirmacao(p_conf, 'criar');
    insert into public.produto_pontos_mapa (nome_local, apa, tipo_atividade, responsavel, data_implantacao,
      lat, lng, foto_url, foto_nome, observacao, status, criado_por, geometry_type)
    values (v_nome, v_apa, nullif(btrim(p_dados->>'tipo_atividade'), ''), nullif(btrim(p_dados->>'responsavel'), ''),
      nullif(p_dados->>'data_implantacao', '')::date, v_lat, v_lng,
      nullif(p_dados->>'foto_url', ''), nullif(p_dados->>'foto_nome', ''), nullif(btrim(p_dados->>'observacao'), ''),
      'ativo', auth.uid(), 'ponto')
    returning id into v_id;
    perform public.fn_mapa_log('criar', null, (select to_jsonb(p) from public.produto_pontos_mapa p where p.id = v_id));
  else
    select * into v_ant from public.produto_pontos_mapa where id = p_id and geometry_type = 'ponto' for update;
    if not found then raise exception 'MAPA_PONTO_NAO_ENCONTRADO'; end if;
    if not coalesce(public.fn_mapa_pode_editar(v_ant.entrega_id), false) then
      raise exception 'MAPA_SEM_PERMISSAO' using errcode = '42501';
    end if;
    perform public.fn_mapa_usar_confirmacao(p_conf, 'editar');
    update public.produto_pontos_mapa set
      nome_local = v_nome, apa = v_apa,
      tipo_atividade = nullif(btrim(p_dados->>'tipo_atividade'), ''),
      responsavel = nullif(btrim(p_dados->>'responsavel'), ''),
      data_implantacao = nullif(p_dados->>'data_implantacao', '')::date,
      lat = v_lat, lng = v_lng,
      foto_url = nullif(p_dados->>'foto_url', ''), foto_nome = nullif(p_dados->>'foto_nome', ''),
      observacao = nullif(btrim(p_dados->>'observacao'), ''), status = 'ativo'
    where id = p_id;
    v_id := p_id;
    perform public.fn_mapa_log('editar', to_jsonb(v_ant), (select to_jsonb(p) from public.produto_pontos_mapa p where p.id = v_id));
  end if;
  return v_id;
end $$;
revoke all on function public.fn_mapa_ponto_salvar(uuid, uuid, jsonb) from public, anon;
grant execute on function public.fn_mapa_ponto_salvar(uuid, uuid, jsonb) to authenticated;

-- ── Registro de acesso a dado pessoal do mapa (CAR e camadas) ──────────
create table if not exists public.mapa_dados_pessoais_acessos (
  id          uuid primary key default gen_random_uuid(),
  usuario_id  uuid not null references public.usuarios(id),
  origem      text not null check (origem in ('car','camada')),
  referencia  text not null,
  criado_em   timestamptz not null default now()
);
alter table public.mapa_dados_pessoais_acessos enable row level security;
revoke all on public.mapa_dados_pessoais_acessos from public, anon, authenticated;
create index if not exists mapa_dp_acessos_usuario_idx on public.mapa_dados_pessoais_acessos (usuario_id, criado_em desc);
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'mapa_dados_pessoais_acessos' and policyname = 'mapa_dp_acessos_admin') then
    create policy mapa_dp_acessos_admin on public.mapa_dados_pessoais_acessos for select to authenticated
      using (public.fn_perfil_atual() in ('super_admin','coordenacao'));
  end if;
end $$;
grant select on public.mapa_dados_pessoais_acessos to authenticated;
comment on table public.mapa_dados_pessoais_acessos is
  'Quem consultou dado pessoal no Mapa Interativo (proprietário do CAR, ocupante em camada enviada). Só inclusão, pelas funções; leitura super_admin/coordenação. ROPA TRAT-010/011.';

-- ── J5. CAR: dados do imóvel só pela função ───────────────────────────
create or replace function public.fn_car_dados_imovel(p_cod text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v jsonb;
begin
  if auth.uid() is null or not coalesce(public.fn_modulo_liberado('mapa'), false) then
    raise exception 'Sem acesso ao Mapa Interativo.' using errcode = '42501';
  end if;
  if p_cod is null or btrim(p_cod) = '' then return null; end if;
  select jsonb_build_object('nom_imovel', nom_imovel, 'nome_compl', nome_compl, 'cpf_cnpj_mascara', cpf_cnpj_mascara,
           'num_area_i', num_area_i, 'num_modulo', num_modulo, 'nom_munici', nom_munici, 'ind_status', ind_status,
           'condicao_i', condicao_i, 'nome_class', nome_class, 'tipo_docum', tipo_docum, 'nome_docum', nome_docum,
           'dat_criaca', dat_criaca)
    into v from public.car_dados_locais where cod_imovel = btrim(p_cod) limit 1;
  if v is not null then
    insert into public.mapa_dados_pessoais_acessos (usuario_id, origem, referencia) values (auth.uid(), 'car', btrim(p_cod));
  end if;
  return v;
end $$;
revoke all on function public.fn_car_dados_imovel(text) from public, anon;
grant execute on function public.fn_car_dados_imovel(text) to authenticated;

-- A leitura direta da tabela fica só para o super_admin (manutenção da base).
alter policy car_dados_select on public.car_dados_locais to authenticated
  using (public.fn_perfil_atual() = 'super_admin');

-- apa_demarcacoes: a policy de escrita checava usuarios.perfil sem "ativo" e TO public.
alter policy "escrita super_admin" on public.apa_demarcacoes to authenticated
  using (public.fn_perfil_atual() = 'super_admin')
  with check (public.fn_perfil_atual() = 'super_admin');

-- ── G5. Dado pessoal fora do GeoJSON das camadas ───────────────────────
create table if not exists public.apa_demarcacoes_dados_pessoais (
  camada_id  uuid not null references public.apa_demarcacoes(id) on delete cascade
             deferrable initially deferred,   -- a linha nasce no BEFORE INSERT da camada
  pid        uuid not null,
  dados      jsonb not null default '{}'::jsonb,
  criado_em  timestamptz not null default now(),
  primary key (camada_id, pid)
);
alter table public.apa_demarcacoes_dados_pessoais enable row level security;
revoke all on public.apa_demarcacoes_dados_pessoais from public, anon, authenticated;
comment on table public.apa_demarcacoes_dados_pessoais is
  'Dado pessoal tirado das propriedades das camadas do Mapa Interativo. Sem policy: leitura só por fn_mapa_camada_dados_pessoais(). ROPA TRAT-011.';

-- O que é campo pessoal: pelo NOME da propriedade (o shapefile não diz o que é cada coluna).
-- Lista do SIGUC (367) + telefone, e-mail, morador e beneficiário.
create or replace function public.fn_mapa_campo_pessoal(p_chave text)
returns boolean language sql immutable set search_path = public as $$
  select coalesce(p_chave ~* '^(cpf|cnpj|cpf_?cnpj|cpfcnpj|rg|documento|doc_titular|nome_ocupa\w*|ocupante\w*|propriet\w*|detentor\w*|titular\w*|nome_titul\w*|nome_propr\w*|morador\w*|nome_morad\w*|beneficiari\w*|telefone\w*|celular\w*|fone|e_?mail)$', false)
$$;
revoke all on function public.fn_mapa_campo_pessoal(text) from public, anon;
grant execute on function public.fn_mapa_campo_pessoal(text) to authenticated;

create or replace function public.fn_trg_apa_demarcacoes_extrair_pessoais()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_feats jsonb := '[]'::jsonb;
  f       jsonb;
  v_props jsonb;
  v_pess  jsonb;
  v_pid   uuid;
  k       text;
begin
  if new.geojson is null or jsonb_typeof(new.geojson->'features') is distinct from 'array' then
    return new;
  end if;
  for f in select value from jsonb_array_elements(new.geojson->'features') loop
    v_props := coalesce(f->'properties', '{}'::jsonb);
    v_pess := '{}'::jsonb;
    if jsonb_typeof(v_props) = 'object' then
      for k in select jsonb_object_keys(v_props) loop
        if public.fn_mapa_campo_pessoal(k) then
          if coalesce(v_props->>k, '') <> '' then v_pess := v_pess || jsonb_build_object(k, v_props->k); end if;
          v_props := v_props - k;
        end if;
      end loop;
    end if;
    if v_pess <> '{}'::jsonb then
      v_pid := coalesce(nullif(v_props->>'_dima_pid', '')::uuid, gen_random_uuid());
      insert into public.apa_demarcacoes_dados_pessoais (camada_id, pid, dados)
      values (new.id, v_pid, v_pess)
      on conflict (camada_id, pid) do update set dados = apa_demarcacoes_dados_pessoais.dados || excluded.dados;
      v_props := v_props || jsonb_build_object('_dima_pid', v_pid::text);
    end if;
    v_feats := v_feats || jsonb_build_array(jsonb_set(f, '{properties}', v_props, true));
  end loop;
  new.geojson := jsonb_set(new.geojson, '{features}', v_feats);
  return new;
end $$;
revoke all on function public.fn_trg_apa_demarcacoes_extrair_pessoais() from public, anon, authenticated;

create or replace trigger trg_apa_demarcacoes_extrair_pessoais
  before insert or update of geojson on public.apa_demarcacoes
  for each row execute function public.fn_trg_apa_demarcacoes_extrair_pessoais();

create or replace function public.fn_mapa_camada_dados_pessoais(p_camada uuid, p_pid uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_dados jsonb; v_saida jsonb := '[]'::jsonb; k text; v text;
begin
  if not (coalesce(public.fn_perfil_atual() in ('super_admin','coordenacao'), false)
          and coalesce(public.fn_modulo_liberado('mapa'), false)) then
    raise exception 'Sem permissão para ver dados pessoais desta camada' using errcode = '42501';
  end if;
  select dados into v_dados from public.apa_demarcacoes_dados_pessoais where camada_id = p_camada and pid = p_pid;
  if v_dados is null then return '[]'::jsonb; end if;
  for k, v in select key, value #>> '{}' from jsonb_each(v_dados) order by key loop
    if k ~* '^(cpf|cnpj|cpf_?cnpj|cpfcnpj|rg|documento|doc_titular)$'
       or v ~ '^\D*\d{3}\D?\d{3}\D?\d{3}\D?\d{2}\D*$'
       or v ~ '^\D*\d{2}\D?\d{3}\D?\d{3}\D?\d{4}\D?\d{2}\D*$' then
      v := public.fn_mascara_doc(v);
    end if;
    v_saida := v_saida || jsonb_build_array(jsonb_build_object('campo', k, 'valor', v));
  end loop;
  insert into public.mapa_dados_pessoais_acessos (usuario_id, origem, referencia)
  values (auth.uid(), 'camada', p_camada::text || ':' || p_pid::text);
  return v_saida;
end $$;
revoke all on function public.fn_mapa_camada_dados_pessoais(uuid, uuid) from public, anon;
grant execute on function public.fn_mapa_camada_dados_pessoais(uuid, uuid) to authenticated;

-- ── ROPA ───────────────────────────────────────────────────────────────
insert into public.lgpd_tratamentos (codigo, nome, modulo, finalidade, controlador, operadores, base_legal,
  base_legal_detalhe, categorias_titulares, categorias_dados, dado_sensivel, dado_de_menor, tabelas,
  compartilhamento, transferencia_internacional, retencao_prazo, retencao_criterio, medidas_seguranca, ativo)
select 'TRAT-010', 'Imóveis rurais do CAR no Mapa Interativo', 'mapa',
  'Identificar o imóvel rural e seu titular no painel do CAR do Mapa Interativo, para diagnóstico ambiental das APAs e da área do projeto.',
  'SEMA/AC', 'Supabase (banco); Vercel (hospedagem)', 'art7_iii_politica_publica',
  'Art. 7º, III — execução de política pública ambiental (gestão das APAs e regularização ambiental). Dados públicos do SICAR, importados.',
  array['titulares de imóveis rurais inscritos no CAR'],
  array['nome do titular','CPF/CNPJ mascarado (só os 2 últimos dígitos)','dados do imóvel'],
  false, false, array['car_dados_locais','mapa_dados_pessoais_acessos'],
  'Nenhum. A tela mostra os dados de um imóvel por vez a quem tem o módulo Mapa.',
  'Supabase/Vercel (art. 33) — pendência geral do DIMA', null,
  'Base do SICAR mantida enquanto o painel do CAR for usado; o registro de consulta segue a mesma base.',
  'CPF/CNPJ guardado só mascarado (irreversível, fn_mascara_doc); leitura só por fn_car_dados_imovel (módulo Mapa), com uma linha por consulta em mapa_dados_pessoais_acessos; leitura direta da tabela só super_admin (migração 20261128_mapa_etapa1_a).',
  true
where not exists (select 1 from public.lgpd_tratamentos where codigo = 'TRAT-010');

insert into public.lgpd_tratamentos (codigo, nome, modulo, finalidade, controlador, operadores, base_legal,
  base_legal_detalhe, categorias_titulares, categorias_dados, dado_sensivel, dado_de_menor, tabelas,
  compartilhamento, transferencia_internacional, retencao_prazo, retencao_criterio, medidas_seguranca, ativo)
select 'TRAT-011', 'Ocupantes e detentores em camadas enviadas ao Mapa Interativo', 'mapa',
  'Guardar, separado do desenho, o dado pessoal que vier em camadas cartográficas enviadas ao mapa (ex.: lotes com ocupante), para gestão das APAs.',
  'SEMA/AC', 'Supabase (banco); Vercel (hospedagem)', 'art7_iii_politica_publica',
  'Art. 7º, III — execução de política pública ambiental e de gestão de unidades de conservação.',
  array['ocupantes, detentores e proprietários citados em camadas enviadas'],
  array['CPF/CNPJ','nome','telefone e e-mail, quando vierem no arquivo'],
  false, false, array['apa_demarcacoes_dados_pessoais','mapa_dados_pessoais_acessos'],
  'Nenhum.', 'Supabase/Vercel (art. 33) — pendência geral do DIMA', null,
  'Enquanto a camada existir no mapa; remover a camada remove junto os dados (em cascata).',
  'Separado por gatilho no banco antes de a camada chegar a qualquer navegador; leitura só por fn_mapa_camada_dados_pessoais (super_admin/coordenação com o módulo Mapa), documento mascarado e uma linha por consulta em mapa_dados_pessoais_acessos.',
  true
where not exists (select 1 from public.lgpd_tratamentos where codigo = 'TRAT-011');

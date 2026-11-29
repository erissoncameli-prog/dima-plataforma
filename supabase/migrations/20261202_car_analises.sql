-- ════════════════════════════════════════════════════════════════════════
-- CAR analisado pelo projeto (atividade 1.5.5) — 28/11/2026
-- Plataforma Inteligente de Gestão de Projetos · © 2025–2026 Erisson Cameli Santiago
--
-- Uma linha por imóvel do CAR × entrega de produto que trabalhou nele: análise
-- individual (RAT, notificação, cancelamento), priorização, levantamento cadastral,
-- acompanhamento de processo ou restauração. Serve:
--   · ao Mapa Interativo (camada "CAR analisado pelo projeto" e aba "Projeto" do imóvel);
--   · à Matriz: o indicador "Número de imóveis com CAR analisados" conta IMÓVEIS ÚNICOS
--     de tipo 'analise' — cada imóvel conta uma vez, para a entrega aprovada primeiro
--     (vw_car_analises_contagem). Outra entrega que analisou o mesmo imóvel continua
--     ligada a ele, marcada "já contado".
-- Rastreio: imóvel → entrega → produto → contrato. Nada de nome nem CPF do titular aqui
-- (o nome segue só por fn_car_dados_imovel, que registra a consulta).
-- Escrita só pelas funções (sem policy nem grant); nada se apaga: sai com ativo = false.
-- ════════════════════════════════════════════════════════════════════════

create table if not exists public.car_analises (
  id               uuid primary key default gen_random_uuid(),
  cod_imovel       text not null check (cod_imovel ~ '^[A-Z]{2}-[0-9]{7}-[0-9A-F]{32}$'),
  entrega_id       uuid not null references public.contratos_produtos_entregas(id),
  tipo             text not null check (tipo in ('analise','priorizacao','levantamento','acompanhamento','restauracao')),
  resultado        text check (resultado in ('rat','notificacao','cancelamento','analisado')),
  documento        text,           -- nº do RAT ou da notificação
  situacao         text,           -- como o relatório descreve o imóvel
  recorte          text,           -- APA, entorno, assentamento, município
  area_ha          numeric check (area_ha >= 0),
  app_recompor_ha  numeric check (app_recompor_ha >= 0),
  rl_recompor_ha   numeric check (rl_recompor_ha >= 0),
  observacao       text,
  origem           text not null default 'relatorio' check (origem in ('relatorio','tela')),
  ativo            boolean not null default true,
  inativado_por    uuid references public.usuarios(id),
  inativado_em     timestamptz,
  motivo_inativa   text,
  criado_por       uuid references public.usuarios(id),
  criado_em        timestamptz not null default now(),
  constraint car_analises_resultado_ck check ((tipo = 'analise') = (resultado is not null))
);
create unique index if not exists car_analises_uk on public.car_analises (cod_imovel, entrega_id, tipo) where ativo;
create index if not exists car_analises_entrega_ix on public.car_analises (entrega_id) where ativo;
alter table public.car_analises enable row level security;
revoke all on public.car_analises from anon, authenticated;

comment on table public.car_analises is
  'Imóveis do CAR trabalhados por produtos entregues (atividade 1.5.5): imóvel × entrega × tipo. Mapa (camada "CAR analisado pelo projeto") e contagem da Matriz (vw_car_analises_contagem). Escrita só por fn_car_analises_registrar/_desativar; leitura por fn_car_analises_mapa/_imovel. ROPA TRAT-010.';

create or replace trigger trg_audit_car_analises
  after insert or update on public.car_analises
  for each row execute function public.fn_trg_audit();

-- Nada muda além da marcação de ativo (correção = desativar e registrar de novo).
create or replace function public.fn_trg_car_analises_imutavel()
returns trigger language plpgsql set search_path = public as $$
begin
  if (new.cod_imovel, new.entrega_id, new.tipo, new.resultado, new.documento, new.situacao, new.recorte,
      new.area_ha, new.app_recompor_ha, new.rl_recompor_ha, new.observacao, new.origem, new.criado_por, new.criado_em)
     is distinct from
     (old.cod_imovel, old.entrega_id, old.tipo, old.resultado, old.documento, old.situacao, old.recorte,
      old.area_ha, old.app_recompor_ha, old.rl_recompor_ha, old.observacao, old.origem, old.criado_por, old.criado_em) then
    raise exception 'CAR_ANALISE_IMUTAVEL: o registro não se altera; desative e registre de novo.';
  end if;
  if old.ativo is false and new.ativo then
    raise exception 'CAR_ANALISE_IMUTAVEL: registro desativado não volta; registre de novo.';
  end if;
  return new;
end $$;
revoke execute on function public.fn_trg_car_analises_imutavel() from public, anon, authenticated;
create or replace trigger trg_car_analises_imutavel
  before update on public.car_analises
  for each row execute function public.fn_trg_car_analises_imutavel();

-- ── Contagem: cada imóvel analisado conta uma vez, para a entrega aprovada primeiro ──
create or replace view public.vw_car_analises_contagem as
with a as (
  select ca.id, ca.cod_imovel, ca.entrega_id,
         row_number() over (partition by ca.cod_imovel
                            order by coalesce(e.despacho_data, e.dt_entrega, e.criado_em::date), e.criado_em, e.id) as ordem
    from public.car_analises ca
    join public.contratos_produtos_entregas e on e.id = ca.entrega_id
   where ca.ativo and ca.tipo = 'analise' and e.situacao = 'aprovada'
)
select a.id, a.cod_imovel, a.entrega_id, a.ordem = 1 as contado,
       (select a2.entrega_id from a a2 where a2.cod_imovel = a.cod_imovel and a2.ordem = 1) as contado_em
  from a;
revoke all on public.vw_car_analises_contagem from anon, authenticated;
comment on view public.vw_car_analises_contagem is
  'Imóveis do CAR analisados (tipo analise, entrega aprovada): contado = esta é a entrega que soma o imóvel na Matriz (a aprovada primeiro). Só leitura pelas funções.';

-- Por entrega: quantos imóveis analisou e quantos soma na Matriz.
create or replace function public.fn_car_analises_resumo_entrega(p_entrega uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'imoveis',      count(*),
    'novos',        count(*) filter (where c.contado),
    'ja_contados',  count(*) filter (where not c.contado),
    'rat',          count(*) filter (where ca.resultado = 'rat'),
    'notificacao',  count(*) filter (where ca.resultado = 'notificacao'),
    'cancelamento', count(*) filter (where ca.resultado = 'cancelamento'))
    from public.car_analises ca
    left join public.vw_car_analises_contagem c on c.id = ca.id
   where ca.entrega_id = p_entrega and ca.ativo and ca.tipo = 'analise'
$$;
revoke execute on function public.fn_car_analises_resumo_entrega(uuid) from public, anon;
grant execute on function public.fn_car_analises_resumo_entrega(uuid) to authenticated;

-- ── Leitura para o mapa (módulo Mapa liberado) ──────────────────────────
create or replace function public.fn_car_analises_mapa(p_cod text default null)
returns table (
  id uuid, cod_imovel text, tipo text, resultado text, documento text, situacao text, recorte text,
  area_ha numeric, app_recompor_ha numeric, rl_recompor_ha numeric, observacao text,
  entrega_id uuid, produto_id uuid, produto_numero integer, produto_descricao text,
  contrato_numero text, data_aprovacao date, contado boolean, contado_em_contrato text, contado_em_produto integer)
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not coalesce(public.fn_modulo_liberado('mapa'), false) then
    raise exception 'CAR_ANALISE_SEM_ACESSO: o módulo Mapa não está liberado para você.' using errcode = '42501';
  end if;
  return query
  select ca.id, ca.cod_imovel, ca.tipo, ca.resultado, ca.documento, ca.situacao, ca.recorte,
         ca.area_ha, ca.app_recompor_ha, ca.rl_recompor_ha, ca.observacao,
         ca.entrega_id, cp.id, cp.numero_produto, cp.descricao,
         c.numero::text, coalesce(e.despacho_data, e.dt_entrega),
         coalesce(cc.contado, false), c2.numero::text, cp2.numero_produto
    from car_analises ca
    join contratos_produtos_entregas e on e.id = ca.entrega_id
    join contratos_produtos cp on cp.id = e.produto_id
    join contratos c on c.id = cp.contrato_id
    left join vw_car_analises_contagem cc on cc.id = ca.id
    left join contratos_produtos_entregas e2 on e2.id = cc.contado_em
    left join contratos_produtos cp2 on cp2.id = e2.produto_id
    left join contratos c2 on c2.id = cp2.contrato_id
   where ca.ativo and (p_cod is null or ca.cod_imovel = upper(btrim(p_cod)))
   order by ca.cod_imovel, coalesce(e.despacho_data, e.dt_entrega), e.criado_em;
end $$;
revoke execute on function public.fn_car_analises_mapa(text) from public, anon;
grant execute on function public.fn_car_analises_mapa(text) to authenticated;

-- ── Escrita (registro de nova entrega de produto de CAR) ────────────────
-- p_itens: [{cod_imovel, tipo, resultado?, documento?, situacao?, recorte?, area_ha?, app_recompor_ha?,
--            rl_recompor_ha?, observacao?}]. Quem registra: super_admin/coordenação com o módulo Produtos,
-- ou quem avalia o contrato da entrega. Imóvel já registrado na entrega (mesmo tipo) é ignorado.
create or replace function public.fn_car_analises_registrar(p_entrega uuid, p_itens jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid(); e contratos_produtos_entregas%rowtype; it jsonb;
  v_cod text; v_tipo text; v_res text; v_ins int := 0; v_ign int := 0; v_ct uuid;
begin
  select * into e from contratos_produtos_entregas where id = p_entrega;
  if e.id is null then raise exception 'CAR_ANALISE: entrega não encontrada.'; end if;
  v_ct := fn_contrato_da_entrega(e.produto_id, e.contrato_id);
  if v_uid is null or not (
       exists (select 1 from usuarios u where u.id = v_uid and u.ativo and u.perfil in ('super_admin','coordenacao'))
         and coalesce(fn_modulo_liberado('produtos'), false)
       or coalesce(fn_pode_avaliar_contrato(v_ct), false)) then
    raise exception 'CAR_ANALISE_SEM_PERMISSAO: só a coordenação ou quem avalia o contrato registra os imóveis.' using errcode = '42501';
  end if;
  if jsonb_typeof(p_itens) is distinct from 'array' then raise exception 'CAR_ANALISE: lista de imóveis inválida.'; end if;
  for it in select * from jsonb_array_elements(p_itens) loop
    v_cod := upper(btrim(coalesce(it->>'cod_imovel', '')));
    v_tipo := coalesce(nullif(it->>'tipo', ''), 'analise');
    v_res := nullif(it->>'resultado', '');
    if v_cod !~ '^[A-Z]{2}-[0-9]{7}-[0-9A-F]{32}$' then
      raise exception 'CAR_ANALISE: código do CAR inválido (%).', left(v_cod, 60);
    end if;
    if v_tipo = 'analise' and v_res is null then v_res := 'analisado'; end if;
    if exists (select 1 from car_analises where cod_imovel = v_cod and entrega_id = p_entrega and tipo = v_tipo and ativo) then
      v_ign := v_ign + 1; continue;
    end if;
    insert into car_analises (cod_imovel, entrega_id, tipo, resultado, documento, situacao, recorte, area_ha,
                              app_recompor_ha, rl_recompor_ha, observacao, origem, criado_por)
    values (v_cod, p_entrega, v_tipo, case when v_tipo = 'analise' then v_res end,
            nullif(left(btrim(coalesce(it->>'documento', '')), 80), ''), nullif(left(btrim(coalesce(it->>'situacao', '')), 200), ''),
            nullif(left(btrim(coalesce(it->>'recorte', '')), 120), ''), nullif(it->>'area_ha', '')::numeric,
            nullif(it->>'app_recompor_ha', '')::numeric, nullif(it->>'rl_recompor_ha', '')::numeric,
            nullif(left(btrim(coalesce(it->>'observacao', '')), 300), ''), 'tela', v_uid);
    v_ins := v_ins + 1;
  end loop;
  return jsonb_build_object('registrados', v_ins, 'ja_existiam', v_ign) || fn_car_analises_resumo_entrega(p_entrega);
end $$;
revoke execute on function public.fn_car_analises_registrar(uuid, jsonb) from public, anon;
grant execute on function public.fn_car_analises_registrar(uuid, jsonb) to authenticated;

create or replace function public.fn_car_analises_desativar(p_id uuid, p_motivo text)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not exists (select 1 from usuarios u where u.id = v_uid and u.ativo and u.perfil in ('super_admin','coordenacao')) then
    raise exception 'CAR_ANALISE_SEM_PERMISSAO: só a coordenação desativa um registro.' using errcode = '42501';
  end if;
  if length(btrim(coalesce(p_motivo, ''))) < 10 then
    raise exception 'CAR_ANALISE: explique o motivo (10 letras ou mais).';
  end if;
  update car_analises set ativo = false, inativado_por = v_uid, inativado_em = now(), motivo_inativa = btrim(p_motivo)
   where id = p_id and ativo;
  if not found then raise exception 'CAR_ANALISE: registro não encontrado ou já desativado.'; end if;
end $$;
revoke execute on function public.fn_car_analises_desativar(uuid, text) from public, anon;
grant execute on function public.fn_car_analises_desativar(uuid, text) to authenticated;

-- ── ROPA: o código do CAR liga ao titular (TRAT-010) ─────────────────────
update public.lgpd_tratamentos
   set tabelas = array(select distinct unnest(tabelas || array['car_analises']) order by 1),
       finalidade = finalidade || case when finalidade like '%car_analises%' or finalidade like '%analisados pelo projeto%' then ''
                     else ' Mostrar no mapa os imóveis analisados pelos produtos do projeto (atividade 1.5.5), sem nome nem CPF.' end
 where codigo = 'TRAT-010';

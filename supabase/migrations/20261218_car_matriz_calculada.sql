-- ════════════════════════════════════════════════════════════════════════
-- CAR analisado: indicador da Matriz CALCULADO pela lista de imóveis (pedido do dono, 07/12/2026)
-- Plataforma Inteligente de Gestão de Projetos · © 2025–2026 Erisson Cameli Santiago
--
-- Problema: o valor do indicador "Número de imóveis com CAR analisados" era digitado por entrega e
-- confirmado na conferência, sem cruzar com os imóveis que outros consultores já analisaram. Em
-- 07/12/2026 a conferência lançou 5 CARs para o Produto 3 do contrato 4500571659 sem lista nenhuma.
--
-- Decisão do dono (opção C + lista dentro de Produtos + conferência pelo desenho):
--   1. matriz_itens.calculo = 'car_imoveis_unicos': a contribuição de cada entrega a esse indicador
--      NÃO se digita nem se confirma à mão. O sistema a calcula pela lista de imóveis registrada na
--      entrega (car_analises) e a refaz sozinho sempre que uma lista, uma aprovação ou uma
--      equivalência muda (fn_car_matriz_sincronizar). Entrega sem lista = 0.
--   2. Mesmo terreno com códigos diferentes (cadastro sobreposto, desmembrado): car_equivalencias
--      guarda a decisão de uma pessoa ("é o mesmo imóvel" / "são imóveis diferentes"), tomada a partir
--      da sobreposição dos desenhos do SICAR que a tela mede. Imóveis declarados iguais contam uma vez
--      (vw_car_canonico → vw_car_analises_contagem).
--   3. car_imoveis_contorno: retângulo e área de cada imóvel lido do SICAR (dado público), para a tela
--      só buscar no SICAR os imóveis que podem se sobrepor.
-- Escrita só por função (sem policy nem grant); nada se apaga.
-- ════════════════════════════════════════════════════════════════════════

-- ── 1. Indicador calculado ───────────────────────────────────────────────
alter table public.matriz_itens add column if not exists calculo text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'matriz_itens_calculo_ck') then
    alter table public.matriz_itens add constraint matriz_itens_calculo_ck
      check (calculo is null or calculo in ('car_imoveis_unicos'));
  end if;
end $$;
comment on column public.matriz_itens.calculo is
  'Indicador calculado pelo sistema (não se digita na entrega nem se confirma na conferência). car_imoveis_unicos = imóveis do CAR analisados, únicos, pela lista de cada entrega (car_analises).';

update public.matriz_itens set calculo = 'car_imoveis_unicos'
 where indicador ilike 'Número de imóveis com CAR analisados%' and calculo is null;

-- ── 2. Equivalência entre códigos (mesmo terreno) ────────────────────────
create table if not exists public.car_equivalencias (
  id               uuid primary key default gen_random_uuid(),
  cod_a            text not null check (cod_a ~ '^[A-Z]{2}-[0-9]{7}-[0-9A-F]{32}$'),
  cod_b            text not null check (cod_b ~ '^[A-Z]{2}-[0-9]{7}-[0-9A-F]{32}$'),
  decisao          text not null check (decisao in ('mesmo_imovel','distintos')),
  sobreposicao_pct numeric check (sobreposicao_pct between 0 and 100),
  area_a_ha        numeric check (area_a_ha >= 0),
  area_b_ha        numeric check (area_b_ha >= 0),
  motivo           text not null check (length(btrim(motivo)) >= 10),
  decidido_por     uuid references public.usuarios(id),
  decidido_em      timestamptz not null default now(),
  ativo            boolean not null default true,
  inativado_por    uuid references public.usuarios(id),
  inativado_em     timestamptz,
  motivo_inativa   text,
  constraint car_equivalencias_ordem_ck check (cod_a < cod_b)
);
create unique index if not exists car_equivalencias_uk on public.car_equivalencias (cod_a, cod_b) where ativo;
alter table public.car_equivalencias enable row level security;
revoke all on public.car_equivalencias from anon, authenticated;
comment on table public.car_equivalencias is
  'Decisão de uma pessoa sobre dois códigos do CAR que se sobrepõem: mesmo_imovel (contam uma vez no indicador) ou distintos (o aviso some). Só por fn_car_equivalencia_decidir; nova decisão desativa a anterior. ROPA TRAT-010.';

create or replace trigger trg_audit_car_equivalencias
  after insert or update on public.car_equivalencias
  for each row execute function public.fn_trg_audit();

create or replace function public.fn_trg_car_equivalencias_imutavel()
returns trigger language plpgsql set search_path = public as $$
begin
  if (new.cod_a, new.cod_b, new.decisao, new.sobreposicao_pct, new.area_a_ha, new.area_b_ha, new.motivo, new.decidido_por, new.decidido_em)
     is distinct from
     (old.cod_a, old.cod_b, old.decisao, old.sobreposicao_pct, old.area_a_ha, old.area_b_ha, old.motivo, old.decidido_por, old.decidido_em)
     or (old.ativo is false and new.ativo) then
    raise exception 'CAR_EQUIVALENCIA_IMUTAVEL: a decisão não se altera; decida de novo.';
  end if;
  return new;
end $$;
revoke execute on function public.fn_trg_car_equivalencias_imutavel() from public, anon, authenticated;
create or replace trigger trg_car_equivalencias_imutavel
  before update on public.car_equivalencias
  for each row execute function public.fn_trg_car_equivalencias_imutavel();

-- ── 3. Contorno do imóvel lido do SICAR (cache para achar vizinhos) ──────
create table if not exists public.car_imoveis_contorno (
  cod_imovel     text primary key check (cod_imovel ~ '^[A-Z]{2}-[0-9]{7}-[0-9A-F]{32}$'),
  encontrado     boolean not null,
  lon_min           numeric, lat_min numeric, lon_max numeric, lat_max numeric,
  area_ha        numeric check (area_ha >= 0),
  atualizado_em  timestamptz not null default now(),
  atualizado_por uuid references public.usuarios(id),
  constraint car_imoveis_contorno_ck check (not encontrado or (lon_min <= lon_max and lat_min <= lat_max))
);
alter table public.car_imoveis_contorno enable row level security;
revoke all on public.car_imoveis_contorno from anon, authenticated;
comment on table public.car_imoveis_contorno is
  'Retângulo e área de cada imóvel do CAR como o SICAR devolveu (dado público), gravados pela tela de Produtos ao medir sobreposição. encontrado = false: o código não existe no SICAR. Só por fn_car_contornos_gravar.';

-- ── 4. Imóvel canônico: códigos declarados iguais viram um só ────────────
create or replace view public.vw_car_canonico as
with recursive e(a, b) as (
  select cod_a, cod_b from public.car_equivalencias where ativo and decisao = 'mesmo_imovel'
  union
  select cod_b, cod_a from public.car_equivalencias where ativo and decisao = 'mesmo_imovel'
), r(cod, alc) as (
  select distinct cod_imovel, cod_imovel from public.car_analises where ativo
  union
  select r.cod, e.b from r join e on e.a = r.alc
)
select cod as cod_imovel, min(alc) as canonico from r group by cod;
revoke all on public.vw_car_canonico from anon, authenticated;
comment on view public.vw_car_canonico is
  'Cada código do CAR registrado → o imóvel canônico (menor código do grupo de códigos declarados "mesmo imóvel" em car_equivalencias). Só leitura pelas funções.';

-- Contagem: cada imóvel (canônico) conta uma vez, para a entrega aprovada primeiro
create or replace view public.vw_car_analises_contagem as
with a as (
  select ca.id, ca.cod_imovel, ca.entrega_id, coalesce(k.canonico, ca.cod_imovel) as canonico,
         row_number() over (partition by coalesce(k.canonico, ca.cod_imovel)
                            order by coalesce(e.despacho_data, e.dt_entrega, e.criado_em::date), e.criado_em, e.id, ca.cod_imovel) as ordem
    from public.car_analises ca
    join public.contratos_produtos_entregas e on e.id = ca.entrega_id
    left join public.vw_car_canonico k on k.cod_imovel = ca.cod_imovel
   where ca.ativo and ca.tipo = 'analise' and e.situacao = 'aprovada'
)
select a.id, a.cod_imovel, a.entrega_id, a.ordem = 1 as contado,
       (select a2.entrega_id from a a2 where a2.canonico = a.canonico and a2.ordem = 1) as contado_em,
       a.canonico
  from a;
revoke all on public.vw_car_analises_contagem from anon, authenticated;
comment on view public.vw_car_analises_contagem is
  'Imóveis do CAR analisados (tipo analise, entrega aprovada): contado = esta é a entrega que soma o imóvel na Matriz (a aprovada primeiro). Códigos declarados "mesmo imóvel" (car_equivalencias) contam uma vez. Só leitura pelas funções.';

-- resumo por entrega (agora por imóvel canônico)
create or replace function public.fn_car_analises_resumo_entrega(p_entrega uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'imoveis',      count(*),
    'novos',        count(*) filter (where c.contado),
    'ja_contados',  count(*) filter (where not coalesce(c.contado, false)),
    'rat',          count(*) filter (where ca.resultado = 'rat'),
    'notificacao',  count(*) filter (where ca.resultado = 'notificacao'),
    'cancelamento', count(*) filter (where ca.resultado = 'cancelamento'))
    from public.car_analises ca
    left join public.vw_car_analises_contagem c on c.id = ca.id
   where ca.entrega_id = p_entrega and ca.ativo and ca.tipo = 'analise'
$$;
revoke execute on function public.fn_car_analises_resumo_entrega(uuid) from public, anon;
grant execute on function public.fn_car_analises_resumo_entrega(uuid) to authenticated;

-- ── 5. Sincronização: a contribuição de cada entrega = imóveis únicos que ela soma ──
-- Aprovada: imóveis (canônicos) contados nela → 'confirmado'.
-- Em avaliação ou em conferência: previsão = imóveis que nenhuma entrega aprovada contou → 'pendente'.
-- Sem lista, devolvida ou 0: 'cancelado' (o valor antigo fica na linha, como histórico).
-- Linha 'rejeitado' (decisão antiga da conferência) não é tocada.
create or replace function public.fn_car_matriz_sincronizar()
returns integer language plpgsql security definer set search_path = public as $$
declare
  v_item matriz_itens%rowtype; r record; v_c produto_matriz_contribuicao%rowtype;
  v_st text; v_obs text; v_conf uuid; v_n int := 0; v_valor numeric;
begin
  select * into v_item from matriz_itens where calculo = 'car_imoveis_unicos' and ativo order by criado_em limit 1;
  if v_item.id is null then return 0; end if;
  perform pg_advisory_xact_lock(hashtext('dima_car_matriz'));
  perform set_config('dima.car_matriz', 'sync', true);
  for r in
    with lista as (
      select ca.entrega_id, coalesce(k.canonico, ca.cod_imovel) as canonico
        from car_analises ca left join vw_car_canonico k on k.cod_imovel = ca.cod_imovel
       where ca.ativo and ca.tipo = 'analise'
    ), contados as (
      select distinct canonico, entrega_id from vw_car_analises_contagem where contado
    ), alvo as (
      select e.id as entrega_id, e.situacao,
             count(distinct l.canonico) as total,
             count(distinct l.canonico) filter (where c.entrega_id = e.id) as contados_aqui,
             count(distinct l.canonico) filter (where c.canonico is null) as livres
        from contratos_produtos_entregas e
        join lista l on l.entrega_id = e.id
        left join contados c on c.canonico = l.canonico
       group by e.id, e.situacao
    ), existentes as (
      select distinct m.produto_id as entrega_id from produto_matriz_contribuicao m
       where m.matriz_item_id = v_item.id and m.status in ('pendente','confirmado')
    )
    select coalesce(a.entrega_id, x.entrega_id) as entrega_id, a.situacao, coalesce(a.total, 0) as total,
           case when a.situacao = 'aprovada' then coalesce(a.contados_aqui, 0)
                when a.situacao in ('em_analise','em_conferencia') then coalesce(a.livres, 0)
                else 0 end as valor
      from alvo a full join existentes x on x.entrega_id = a.entrega_id
  loop
    v_st := case when r.valor > 0 and r.situacao = 'aprovada' then 'confirmado'
                 when r.valor > 0 then 'pendente' else 'cancelado' end;
    v_obs := case
      when r.total = 0 then 'Sem lista de imóveis do CAR nesta entrega: não conta no indicador, que é calculado pela lista. Registre os imóveis na entrega (Produtos) para contar.'
      when r.situacao = 'aprovada' then format('Calculado pela lista de imóveis do CAR: %s imóvel(is) contado(s) nesta entrega, de %s analisado(s); %s já contado(s) em outra entrega.', r.valor, r.total, r.total - r.valor)
      when r.situacao in ('em_analise','em_conferencia') then format('Previsão pela lista de imóveis do CAR: %s imóvel(is) ainda não contado(s), de %s analisado(s). Conta quando a entrega for aprovada.', r.valor, r.total)
      else 'Entrega devolvida: a lista de imóveis do CAR desta entrega não conta.' end;
    select * into v_c from produto_matriz_contribuicao
     where produto_id = r.entrega_id and matriz_item_id = v_item.id and status <> 'rejeitado'
     order by (status in ('confirmado','pendente')) desc, criado_em desc limit 1;
    if v_st = 'confirmado' then
      select k.conferido_por into v_conf from entrega_conferencias k
       where k.entrega_id = r.entrega_id and k.parte = 'matriz' and k.ativo order by k.conferido_em desc limit 1;
    else v_conf := null; end if;
    if v_c.id is null then
      if v_st = 'cancelado' then continue; end if;
      insert into produto_matriz_contribuicao (produto_id, matriz_item_id, valor, unidade, observacao, status,
                                               criado_por, confirmado_por, confirmado_em, justificativa_fora)
      values (r.entrega_id, v_item.id, r.valor, v_item.unidade, v_obs, v_st, auth.uid(),
              case when v_st = 'confirmado' then v_conf end, case when v_st = 'confirmado' then now() end,
              'Calculado pela lista de imóveis do CAR registrada na entrega.');
      v_n := v_n + 1;
    else
      v_valor := case when v_st = 'cancelado' then v_c.valor else r.valor end;
      if (v_c.valor, v_c.status, coalesce(v_c.observacao, '')) is distinct from (v_valor, v_st, v_obs) then
        update produto_matriz_contribuicao
           set valor = v_valor, status = v_st, observacao = v_obs,
               confirmado_por = case when v_st = 'confirmado' and v_c.status <> 'confirmado' then coalesce(v_conf, confirmado_por) else confirmado_por end,
               confirmado_em  = case when v_st = 'confirmado' and v_c.status <> 'confirmado' then now() else confirmado_em end
         where id = v_c.id;
        v_n := v_n + 1;
      end if;
    end if;
  end loop;
  perform set_config('dima.car_matriz', '', true);
  return v_n;
end $$;
revoke execute on function public.fn_car_matriz_sincronizar() from public, anon, authenticated;

-- Guarda: contribuição a indicador calculado só pela sincronização
create or replace function public.fn_trg_pmc_calculado()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if current_setting('dima.car_matriz', true) is distinct from 'sync'
     and (exists (select 1 from matriz_itens where id = new.matriz_item_id and calculo is not null)
          or (tg_op = 'UPDATE' and exists (select 1 from matriz_itens where id = old.matriz_item_id and calculo is not null)))
     and (tg_op = 'INSERT'
          or (new.valor, new.status, new.matriz_item_id, new.produto_id) is distinct from (old.valor, old.status, old.matriz_item_id, old.produto_id)) then
    raise exception 'MATRIZ_CALCULADO: este indicador é calculado pela lista de imóveis do CAR registrada na entrega — não se informa nem se confirma à mão.';
  end if;
  return new;
end $$;
revoke execute on function public.fn_trg_pmc_calculado() from public, anon, authenticated;
create or replace trigger trg_pmc_calculado
  before insert or update on public.produto_matriz_contribuicao
  for each row execute function public.fn_trg_pmc_calculado();

-- Gatilhos que refazem o cálculo
create or replace function public.fn_trg_car_matriz_sync_stmt()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform fn_car_matriz_sincronizar();
  return null;
end $$;
revoke execute on function public.fn_trg_car_matriz_sync_stmt() from public, anon, authenticated;

create or replace trigger trg_car_analises_matriz
  after insert or update on public.car_analises
  for each statement execute function public.fn_trg_car_matriz_sync_stmt();
create or replace trigger trg_car_equivalencias_matriz
  after insert or update on public.car_equivalencias
  for each statement execute function public.fn_trg_car_matriz_sync_stmt();

create or replace function public.fn_trg_entrega_car_matriz()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.situacao is distinct from old.situacao
     and (exists (select 1 from car_analises where entrega_id = new.id and ativo)
          or exists (select 1 from produto_matriz_contribuicao m join matriz_itens i on i.id = m.matriz_item_id
                      where m.produto_id = new.id and i.calculo is not null and m.status in ('pendente','confirmado'))) then
    perform fn_car_matriz_sincronizar();
  end if;
  return null;
end $$;
revoke execute on function public.fn_trg_entrega_car_matriz() from public, anon, authenticated;
create or replace trigger trg_zz_entrega_car_matriz
  after update of situacao on public.contratos_produtos_entregas
  for each row execute function public.fn_trg_entrega_car_matriz();

-- ── 6. Conferência da coordenação: indicador calculado fica de fora das decisões ──
-- (mesma função de 20261206_matriz_entrega_atividade; mudou: item de indicador calculado é ignorado,
--  a previsão calculada conta como contribuição, "não contribui" é recusado se a lista soma, e o valor
--  calculado vigente fica registrado em entrega_conferencias.itens com calculado = true)
create or replace function public.fn_conf_concluir(p_entrega uuid, p_parte text, p_dados jsonb)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid(); e contratos_produtos_entregas%rowtype; v_bloq text; v_retro boolean;
  it jsonb; v_c produto_matriz_contribuicao%rowtype; v_item matriz_itens%rowtype;
  v_valor numeric; v_st text; v_itens jsonb := '[]'; v_novo uuid;
  v_sem boolean; v_just text; v_conf int; v_pend int;
  v_marc int; v_pes jsonb; v_m int; v_h int; v_o int; v_n int; v_tot int; v_vals numeric[];
  v_ra jsonb; v_rb int; v_rp int; v_rd int; v_ram int; v_ri int; v_rn int; v_rtot int; v_vr numeric[]; v_gtot int;
  v_gen entrega_conferencias%rowtype; v_aprovada boolean := false; v_tarefa uuid; v_id uuid; v_calc int;
begin
  if p_parte not in ('matriz','genero') then raise exception 'CONFERENCIA: parte inválida.'; end if;
  select * into e from contratos_produtos_entregas where id = p_entrega for update;
  if e.id is null then raise exception 'CONFERENCIA: entrega não encontrada.'; end if;
  if e.situacao not in ('em_conferencia','aprovada') then
    raise exception 'CONFERENCIA_FORA: esta entrega não está em conferência (situação %).', e.situacao;
  end if;
  v_retro := e.situacao = 'aprovada';
  v_bloq := fn_conf_bloqueio(p_entrega, p_parte, v_uid);
  if v_bloq is not null then raise exception 'CONFERENCIA_SEM_PERMISSAO: %', v_bloq using errcode = '42501'; end if;
  perform set_config('dima.conferencia', 'rpc', true);

  v_just := nullif(btrim(coalesce(p_dados->>'justificativa', '')), '');

  if p_parte = 'matriz' then
    v_sem := coalesce((p_dados->>'sem_contribuicao')::boolean, false);
    for it in select * from jsonb_array_elements(coalesce(p_dados->'itens', '[]'::jsonb)) loop
      -- indicador calculado (imóveis do CAR): o sistema calcula pela lista da entrega; a conferência não mexe
      if exists (select 1 from matriz_itens mi where mi.calculo is not null
                  and mi.id = coalesce((select pm.matriz_item_id from produto_matriz_contribuicao pm
                                         where pm.id = nullif(it->>'contrib_id', '')::uuid and pm.produto_id = p_entrega),
                                       nullif(it->>'matriz_item_id', '')::uuid)) then
        continue;
      end if;
      v_st := it->>'status';
      if v_st not in ('confirmado','rejeitado') then
        raise exception 'CONFERENCIA_MATRIZ: decida cada indicador (confirmar ou rejeitar).';
      end if;
      v_valor := nullif(it->>'valor', '')::numeric;
      if v_st = 'confirmado' and coalesce(v_valor, 0) <= 0 then
        raise exception 'CONFERENCIA_MATRIZ: informe um valor maior que zero para cada indicador confirmado.';
      end if;
      if nullif(it->>'contrib_id', '') is not null then
        select * into v_c from produto_matriz_contribuicao where id = (it->>'contrib_id')::uuid and produto_id = p_entrega;
        if v_c.id is null or v_c.status = 'cancelado' then
          raise exception 'CONFERENCIA_MATRIZ: um dos vínculos não pertence a esta entrega.';
        end if;
        update produto_matriz_contribuicao
           set status = v_st, valor = case when v_st = 'confirmado' then v_valor else valor end,
               confirmado_por = v_uid, confirmado_em = now()
         where id = v_c.id;
        v_itens := v_itens || jsonb_build_object('contrib_id', v_c.id, 'matriz_item_id', v_c.matriz_item_id,
                     'valor', case when v_st = 'confirmado' then v_valor else v_c.valor end,
                     'valor_antes', v_c.valor, 'status', v_st, 'status_antes', v_c.status);
      else
        if v_st <> 'confirmado' then continue; end if;
        select * into v_item from matriz_itens where id = nullif(it->>'matriz_item_id', '')::uuid and ativo;
        if v_item.id is null then raise exception 'CONFERENCIA_MATRIZ: indicador da Matriz inválido.'; end if;
        insert into produto_matriz_contribuicao (produto_id, matriz_item_id, valor, unidade, observacao, status,
                                                 criado_por, confirmado_por, confirmado_em, justificativa_fora)
        values (p_entrega, v_item.id, v_valor, v_item.unidade,
                'Incluído na conferência da coordenação' || case when v_retro then ' (retroativa)' else '' end,
                'confirmado', v_uid, v_uid, now(), nullif(btrim(coalesce(it->>'justificativa_fora', '')), ''))
        returning id into v_novo;
        v_itens := v_itens || jsonb_build_object('contrib_id', v_novo, 'matriz_item_id', v_item.id, 'valor', v_valor,
                                                 'status', 'confirmado', 'status_antes', null,
                                                 'justificativa_fora', nullif(btrim(coalesce(it->>'justificativa_fora', '')), ''));
      end if;
    end loop;

    if exists (select 1 from produto_matriz_contribuicao where produto_id = p_entrega and status = 'confirmado'
                group by matriz_item_id having count(*) > 1) then
      raise exception 'CONFERENCIA_MATRIZ: o mesmo indicador aparece duas vezes — rejeite um deles.';
    end if;

    select count(*) filter (where m.status = 'pendente' and i.calculo is null),
           count(*) filter (where m.status = 'confirmado' or (m.status = 'pendente' and i.calculo is not null)),
           count(*) filter (where i.calculo is not null and m.status in ('pendente','confirmado') and m.valor > 0)
      into v_pend, v_conf, v_calc
      from produto_matriz_contribuicao m join matriz_itens i on i.id = m.matriz_item_id where m.produto_id = p_entrega;
    if v_sem and v_calc > 0 then
      raise exception 'CONFERENCIA_MATRIZ: a lista de imóveis do CAR desta entrega soma no indicador — se a lista estiver errada, devolva a entrega para corrigir; não marque "não contribui".';
    end if;
    -- registro: o valor calculado que estava valendo na hora da conferência
    select v_itens || coalesce(jsonb_agg(jsonb_build_object('contrib_id', m.id, 'matriz_item_id', m.matriz_item_id, 'valor', m.valor,
                                         'status', m.status, 'calculado', true)), '[]'::jsonb)
      into v_itens
      from produto_matriz_contribuicao m join matriz_itens i on i.id = m.matriz_item_id
     where m.produto_id = p_entrega and i.calculo is not null and m.status in ('pendente','confirmado');
    if v_pend > 0 then
      raise exception 'CONFERENCIA_MATRIZ: ainda há % indicador(es) sem decisão.', v_pend;
    end if;
    if v_sem and v_conf > 0 then
      raise exception 'CONFERENCIA_MATRIZ: há indicador confirmado — desmarque "não contribui" ou rejeite os indicadores.';
    end if;
    if not v_sem and v_conf = 0 then
      raise exception 'CONFERENCIA_MATRIZ: confirme ao menos um indicador ou marque que o produto não contribui para a Matriz.';
    end if;
    if v_sem and length(coalesce(v_just, '')) < 10 then
      raise exception 'CONFERENCIA_MATRIZ: explique por que o produto não contribui para a Matriz (10 letras ou mais).';
    end if;

    update entrega_conferencias set ativo = false, inativada_em = now(), motivo_inativa = 'Conferência refeita'
     where entrega_id = p_entrega and parte = 'matriz' and ativo;
    insert into entrega_conferencias (entrega_id, parte, decisao, retroativa, conferido_por, sem_contribuicao, itens,
                                      justificativa, observacao, ia_sugestao, ia_uso)
    values (p_entrega, 'matriz', 'concluida', v_retro, v_uid, v_sem, v_itens, v_just,
            nullif(btrim(coalesce(p_dados->>'observacao', '')), ''), p_dados->'ia_sugestao',
            coalesce(nullif(p_dados->>'ia_uso', ''), 'sem_ia'))
    returning id into v_id;

    select * into v_gen from entrega_conferencias where entrega_id = p_entrega and parte = 'genero' and ativo and decisao = 'concluida'
      order by conferido_em desc limit 1;
    if v_gen.id is not null then
      v_vals := fn_conf_valores_pessoas(p_entrega);
      v_vr := fn_conf_valores_pessoas_raca(p_entrega);
      v_tot := coalesce(v_gen.pessoas_mulheres, 0) + coalesce(v_gen.pessoas_homens, 0) + coalesce(v_gen.pessoas_outro, 0)
               + coalesce(v_gen.pessoas_nao_informado, 0);
      v_rtot := fn_conf_total_raca(v_gen);
      if (array_length(v_vals, 1) > 0 and (v_gen.pessoas_mulheres is null or not (v_tot::numeric = any(v_vals))))
         or (array_length(v_vr, 1) > 0 and (v_rtot is null or not (v_rtot::numeric = any(v_vr)))) then
        update entrega_conferencias set ativo = false, inativada_em = now(),
               motivo_inativa = 'A conferência da Matriz mudou o número de pessoas — confira de novo as pessoas por sexo e por cor ou raça.'
         where id = v_gen.id;
        if not v_retro then
          v_tarefa := fn_conf_criar_tarefa(p_entrega, 'genero');
          update contratos_produtos_entregas set conf_tarefa_genero = v_tarefa where id = p_entrega;
        end if;
      end if;
    end if;
  else
    v_marc := nullif(p_dados->>'marcador', '')::int;
    if v_marc is null or v_marc not between 0 and 3 then
      raise exception 'CONFERENCIA_GENERO: escolha o marcador de gênero (0 a 3).';
    end if;
    if length(coalesce(v_just, '')) < 10 then
      raise exception 'CONFERENCIA_GENERO: escreva a justificativa do marcador (10 letras ou mais).';
    end if;
    v_pes := p_dados->'pessoas';
    if v_pes is not null and jsonb_typeof(v_pes) = 'object' then
      v_m := nullif(v_pes->>'mulheres', '')::int; v_h := nullif(v_pes->>'homens', '')::int;
      v_o := coalesce(nullif(v_pes->>'outro', '')::int, 0); v_n := coalesce(nullif(v_pes->>'nao_informado', '')::int, 0);
      if v_m is null or v_h is null or least(v_m, v_h, v_o, v_n) < 0 then
        raise exception 'CONFERENCIA_GENERO: informe quantas mulheres e quantos homens (0 se ninguém).';
      end if;
      v_tot := v_m + v_h + v_o + v_n;
    end if;
    v_vals := fn_conf_valores_pessoas(p_entrega);
    if array_length(v_vals, 1) > 0 then
      if v_tot is null then
        raise exception 'CONFERENCIA_GENERO: o produto tem indicador de pessoas na Matriz — informe as pessoas alcançadas por sexo.';
      end if;
      if not (v_tot::numeric = any(v_vals)) then
        raise exception 'CONFERENCIA_GENERO: a soma por sexo (%) não bate com o indicador de pessoas da Matriz (%).',
          v_tot, array_to_string(v_vals, ', ');
      end if;
    end if;

    v_ra := p_dados->'raca';
    if v_ra is not null and jsonb_typeof(v_ra) = 'object' then
      v_rb := coalesce(nullif(v_ra->>'branca', '')::int, 0); v_rp := coalesce(nullif(v_ra->>'preta', '')::int, 0);
      v_rd := coalesce(nullif(v_ra->>'parda', '')::int, 0); v_ram := coalesce(nullif(v_ra->>'amarela', '')::int, 0);
      v_ri := coalesce(nullif(v_ra->>'indigena', '')::int, 0); v_rn := coalesce(nullif(v_ra->>'nao_informado', '')::int, 0);
      if least(v_rb, v_rp, v_rd, v_ram, v_ri, v_rn) < 0 then
        raise exception 'CONFERENCIA_GENERO: as pessoas por cor ou raça não podem ser negativas.';
      end if;
      v_rtot := v_rb + v_rp + v_rd + v_ram + v_ri + v_rn;
    end if;
    v_vr := fn_conf_valores_pessoas_raca(p_entrega);
    if array_length(v_vr, 1) > 0 then
      if v_rtot is null then
        raise exception 'CONFERENCIA_GENERO: o produto alimenta indicador ligado ao ODS 18 (igualdade étnico-racial) — informe as pessoas alcançadas por cor ou raça.';
      end if;
      if not (v_rtot::numeric = any(v_vr)) then
        raise exception 'CONFERENCIA_GENERO: a soma por cor ou raça (%) não bate com o indicador de pessoas da Matriz (%).',
          v_rtot, array_to_string(v_vr, ', ');
      end if;
    end if;
    if v_rtot is not null and v_tot is not null and v_rtot <> v_tot then
      raise exception 'CONFERENCIA_GENERO: a soma por cor ou raça (%) é diferente da soma por sexo (%) — são as mesmas pessoas.', v_rtot, v_tot;
    end if;

    update entrega_conferencias set ativo = false, inativada_em = now(), motivo_inativa = 'Conferência refeita'
     where entrega_id = p_entrega and parte = 'genero' and ativo;
    insert into entrega_conferencias (entrega_id, parte, decisao, retroativa, conferido_por, marcador_genero,
                                      pessoas_mulheres, pessoas_homens, pessoas_outro, pessoas_nao_informado,
                                      pessoas_branca, pessoas_preta, pessoas_parda, pessoas_amarela, pessoas_indigena,
                                      pessoas_raca_nao_informado,
                                      justificativa, observacao, ia_sugestao, ia_uso)
    values (p_entrega, 'genero', 'concluida', v_retro, v_uid, v_marc, v_m, v_h,
            case when v_tot is null then null else v_o end, case when v_tot is null then null else v_n end,
            v_rb, v_rp, v_rd, v_ram, v_ri, v_rn,
            v_just, nullif(btrim(coalesce(p_dados->>'observacao', '')), ''), p_dados->'ia_sugestao',
            coalesce(nullif(p_dados->>'ia_uso', ''), 'sem_ia'))
    returning id into v_id;
  end if;

  if not v_retro then
    perform fn_lic_fechar_tarefa(case p_parte when 'matriz' then e.conf_tarefa_matriz else e.conf_tarefa_genero end,
                                 'concluida', v_uid, 'Conferência concluída.');
    if exists (select 1 from entrega_conferencias where entrega_id = p_entrega and parte = 'matriz' and ativo and decisao = 'concluida')
       and exists (select 1 from entrega_conferencias where entrega_id = p_entrega and parte = 'genero' and ativo and decisao = 'concluida') then
      perform set_config('dima.conferencia', 'concluir', true);
      update contratos_produtos_entregas set situacao = 'aprovada', atualizado_em = now() where id = p_entrega;
      perform set_config('dima.conferencia', 'rpc', true);
      v_aprovada := true;
    end if;
  end if;
  perform set_config('dima.conferencia', '', true);

  return jsonb_build_object('conferencia_id', v_id, 'parte', p_parte, 'retroativa', v_retro, 'aprovada', v_aprovada,
    'produto_id', e.produto_id, 'entrega_id', e.id,
    'evento', case when coalesce(e.tipo_decisao, 'aprovacao_total') = 'aprovacao_parcial' then 'aprovado_parcial' else 'aprovado' end);
end $function$;
create or replace function public.fn_conf_detalhe(p_entrega uuid)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare v_uid uuid := auth.uid(); e contratos_produtos_entregas%rowtype; v_ct uuid;
begin
  if not fn_conf_pode_ver(v_uid) then raise exception 'CONFERENCIA_SEM_PERMISSAO: sem acesso à conferência.' using errcode = '42501'; end if;
  select * into e from contratos_produtos_entregas where id = p_entrega;
  if e.id is null then raise exception 'CONFERENCIA: entrega não encontrada.'; end if;
  v_ct := fn_contrato_da_entrega(e.produto_id, e.contrato_id);
  return jsonb_build_object(
    'entrega', jsonb_build_object('id', e.id, 'produto_id', e.produto_id, 'numero_entrega', e.numero_entrega, 'situacao', e.situacao,
       'tipo_decisao', e.tipo_decisao, 'pct_entregue', e.pct_entregue, 'valor_entregue', e.valor_entregue,
       'despacho_numero', e.despacho_numero, 'despacho_texto', e.despacho_texto, 'despachado_em', e.despachado_em,
       'despachado_por', (select nome_completo from usuarios where id = e.despachado_por),
       'arquivo_url', e.arquivo_url, 'arquivo_nome', e.arquivo_nome,
       'nota_tecnica_url', e.nota_tecnica_url, 'nota_tecnica_nome', e.nota_tecnica_nome,
       'iniciada_em', e.conferencia_iniciada_em),
    'produto', (select jsonb_build_object('numero_produto', cp.numero_produto, 'descricao', cp.descricao, 'valor_brl', cp.valor_brl)
                  from contratos_produtos cp where cp.id = e.produto_id),
    'contrato', (select jsonb_build_object('id', c.id, 'numero', c.numero, 'objeto', c.objeto_pt, 'atividade', a.codigo,
                        'atividade_nome', a.nome_pt, 'fornecedor', f.nome)
                   from contratos c left join atividades a on a.id = c.atividade_id left join fornecedores f on f.id = c.fornecedor_id
                  where c.id = v_ct),
    'documentos', coalesce((select jsonb_agg(jsonb_build_object('url', d.arquivo_url, 'nome', d.arquivo_nome, 'tipo', d.tipo_documento) order by d.inserido_em)
                              from entrega_documentos d where d.entrega_id = e.id), '[]'),
    'contribuicoes', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'matriz_item_id', m.matriz_item_id, 'valor', m.valor,
                        'status', m.status, 'observacao', m.observacao, 'unidade', coalesce(i.unidade, m.unidade),
                        'indicador', i.indicador, 'resultado', i.resultado, 'produto_codigo', i.produto_codigo,
                        'ods18', '18' = any(coalesce(i.ods, '{}'::text[])), 'calculo', i.calculo,
                        'criado_por', u.nome_completo) order by m.criado_em)
                     from produto_matriz_contribuicao m join matriz_itens i on i.id = m.matriz_item_id
                     left join usuarios u on u.id = m.criado_por
                    where m.produto_id = e.id and m.status <> 'cancelado'), '[]'),
    'indicadores', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'resultado', i.resultado, 'produto_codigo', i.produto_codigo,
                        'posicao', i.pos, 'indicador', i.indicador, 'unidade', i.unidade, 'meta', i.meta_numerica,
                        'ods18', '18' = any(coalesce(i.ods, '{}'::text[])), 'calculo', i.calculo)
                        order by i.resultado, i.produto_codigo, i.pos)
                     from (select mi.*, row_number() over (partition by mi.produto_codigo order by mi.ordem) pos
                             from matriz_itens mi where mi.ativo) i), '[]'),
    'conferencias', coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'parte', k.parte, 'decisao', k.decisao, 'ativo', k.ativo,
                        'retroativa', k.retroativa, 'por', u.nome_completo, 'em', k.conferido_em, 'sem_contribuicao', k.sem_contribuicao,
                        'itens', k.itens, 'marcador', k.marcador_genero, 'mulheres', k.pessoas_mulheres, 'homens', k.pessoas_homens,
                        'outro', k.pessoas_outro, 'nao_informado', k.pessoas_nao_informado,
                        'raca', case when fn_conf_total_raca(k) is null then null else jsonb_build_object(
                          'branca', k.pessoas_branca, 'preta', k.pessoas_preta, 'parda', k.pessoas_parda, 'amarela', k.pessoas_amarela,
                          'indigena', k.pessoas_indigena, 'nao_informado', k.pessoas_raca_nao_informado) end,
                        'justificativa', k.justificativa,
                        'observacao', k.observacao, 'motivo_inativa', k.motivo_inativa, 'ia_uso', k.ia_uso) order by k.conferido_em desc)
                     from entrega_conferencias k join usuarios u on u.id = k.conferido_por where k.entrega_id = e.id), '[]'),
    'valores_pessoas', to_jsonb(fn_conf_valores_pessoas(e.id)),
    'valores_pessoas_raca', to_jsonb(fn_conf_valores_pessoas_raca(e.id)),
    'bloqueio', jsonb_build_object('matriz', fn_conf_bloqueio(e.id, 'matriz', v_uid), 'genero', fn_conf_bloqueio(e.id, 'genero', v_uid))
  );
end $function$;

-- Lista de indicadores do contrato: diz qual é calculado (a tela não oferece digitar)
create or replace function public.fn_matriz_indicadores_contrato(p_contrato uuid)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare v_at uuid; v_cod text; v_nome text;
begin
  if coalesce(auth.role(), '') <> 'service_role'
     and not exists (select 1 from usuarios where id = auth.uid() and ativo) then
    raise exception 'MATRIZ: sem acesso.' using errcode = '42501';
  end if;
  select c.atividade_id into v_at from contratos c where c.id = p_contrato;
  select a.codigo, a.nome_pt into v_cod, v_nome from atividades a where a.id = v_at;
  return jsonb_build_object(
    'atividade', case when v_cod is null then null else jsonb_build_object('id', v_at, 'codigo', v_cod, 'nome', v_nome) end,
    'indicadores', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', i.id, 'resultado', i.resultado, 'produto_codigo', i.produto_codigo, 'posicao', i.pos,
               'codigo', i.produto_codigo || '·' || i.pos, 'produto_titulo', i.produto_titulo,
               'indicador', i.indicador, 'unidade', i.unidade, 'meta', i.meta_numerica, 'meta_descricao', i.meta_descricao,
               'confirmado', coalesce(p.realizado_confirmado, 0), 'pendente', coalesce(p.realizado_pendente, 0),
               'falta', case when i.meta_numerica is null then null
                             else greatest(i.meta_numerica - coalesce(p.realizado_confirmado, 0) - coalesce(p.realizado_pendente, 0), 0) end,
               'ods18', '18' = any(coalesce(i.ods, '{}'::text[])),
               'calculo', i.calculo,
               'da_atividade', i.da)
             order by (not i.da), i.ordem)
        from (select mi.*, row_number() over (partition by mi.produto_codigo order by mi.ordem) pos,
                     exists (select 1 from atividade_matriz am where am.atividade_id = v_at and am.matriz_item_id = mi.id) da
                from matriz_itens mi where mi.ativo) i
        left join vw_matriz_progresso p on p.id = i.id), '[]'::jsonb));
end $$;
revoke execute on function public.fn_matriz_indicadores_contrato(uuid) from public, anon;
grant execute on function public.fn_matriz_indicadores_contrato(uuid) to authenticated, service_role;

-- ── 7. Quem faz o quê na lista de imóveis de uma entrega ─────────────────
-- vê o contrato (RLS de contratos) — função de quem chama, sem SECURITY DEFINER
create or replace function public.fn_car_ve_contrato(p_contrato uuid)
returns boolean language sql stable set search_path = public as $$
  select exists (select 1 from contratos where id = p_contrato)
$$;
revoke execute on function public.fn_car_ve_contrato(uuid) from public, anon;
grant execute on function public.fn_car_ve_contrato(uuid) to authenticated;

-- registrar/retirar: em avaliação = quem avalia o contrato ou a coordenação; em conferência ou aprovada = só a
-- coordenação/super_admin com Produtos, com motivo. Decidir equivalência = coordenação/super_admin ou quem confere a Matriz.
-- O fornecedor do contrato vê a própria lista sem saber de qual contrato é o imóvel repetido.
create or replace function public.fn_car_pode(p_entrega uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); e contratos_produtos_entregas%rowtype; v_ct uuid;
  v_coord boolean; v_aval boolean; v_forn boolean; v_confm boolean; v_ver boolean; v_reg boolean;
begin
  select * into e from contratos_produtos_entregas where id = p_entrega;
  if e.id is null or v_uid is null or not exists (select 1 from usuarios where id = v_uid and ativo) then
    return jsonb_build_object('ver', false, 'registrar', false, 'retirar', false, 'decidir', false, 'fornecedor', false, 'motivo', false);
  end if;
  v_ct := fn_contrato_da_entrega(e.produto_id, e.contrato_id);
  v_coord := exists (select 1 from usuarios u where u.id = v_uid and u.ativo
                      and (u.perfil = 'super_admin' or (u.perfil = 'coordenacao' and coalesce(fn_modulo_liberado('produtos'), false))));
  v_aval := coalesce(fn_pode_avaliar_contrato(v_ct), false);
  v_forn := coalesce(fn_eh_fornecedor_do_contrato(v_ct), false);
  v_confm := exists (select 1 from produto_conferentes c where c.usuario_id = v_uid and c.parte = 'matriz' and c.ativo);
  v_ver := coalesce(fn_car_ve_contrato(v_ct), false) or coalesce(fn_conf_pode_ver(v_uid), false);
  v_reg := not v_forn and ((e.situacao = 'em_analise' and (v_aval or v_coord))
                           or (e.situacao in ('em_conferencia','aprovada') and v_coord));
  return jsonb_build_object('ver', v_ver, 'registrar', v_reg, 'retirar', v_reg,
    'decidir', not v_forn and (v_coord or v_confm), 'fornecedor', v_forn and not v_coord,
    'motivo', e.situacao in ('em_conferencia','aprovada'), 'situacao', e.situacao);
end $$;
revoke execute on function public.fn_car_pode(uuid) from public, anon;
grant execute on function public.fn_car_pode(uuid) to authenticated;

create or replace function public.fn_car_entrega_rotulo(p_entrega uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('entrega_id', e.id, 'numero_entrega', e.numero_entrega, 'situacao', e.situacao,
           'data', coalesce(e.despacho_data, e.dt_entrega), 'produto_id', cp.id, 'produto', cp.numero_produto,
           'contrato', c.numero)
    from contratos_produtos_entregas e
    join contratos_produtos cp on cp.id = e.produto_id
    join contratos c on c.id = cp.contrato_id
   where e.id = p_entrega
$$;
revoke execute on function public.fn_car_entrega_rotulo(uuid) from public, anon, authenticated;

-- ── 8. Leitura da lista de uma entrega (tela de Produtos e conferência) ──
create or replace function public.fn_car_entrega_imoveis(p_entrega uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare e contratos_produtos_entregas%rowtype; v_ct uuid; v_p jsonb; v_forn boolean; v_item matriz_itens%rowtype;
  v_im jsonb; v_res jsonb;
begin
  select * into e from contratos_produtos_entregas where id = p_entrega;
  if e.id is null then raise exception 'CAR_ANALISE: entrega não encontrada.'; end if;
  v_p := fn_car_pode(p_entrega);
  if not coalesce((v_p->>'ver')::boolean, false) then
    raise exception 'CAR_ANALISE_SEM_ACESSO: você não vê este contrato.' using errcode = '42501';
  end if;
  v_forn := coalesce((v_p->>'fornecedor')::boolean, false);
  v_ct := fn_contrato_da_entrega(e.produto_id, e.contrato_id);
  select * into v_item from matriz_itens where calculo = 'car_imoveis_unicos' and ativo order by criado_em limit 1;

  with lista as (
    select ca.*, coalesce(k.canonico, ca.cod_imovel) as canonico
      from car_analises ca left join vw_car_canonico k on k.cod_imovel = ca.cod_imovel
     where ca.entrega_id = p_entrega and ca.ativo
  ), cont as (
    select distinct canonico, contado_em from vw_car_analises_contagem where contado
  ), outros as (
    select distinct coalesce(k.canonico, ca.cod_imovel) as canonico, ca.entrega_id
      from car_analises ca left join vw_car_canonico k on k.cod_imovel = ca.cod_imovel
     where ca.ativo and ca.tipo = 'analise' and ca.entrega_id <> p_entrega
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', l.id, 'cod', l.cod_imovel, 'canonico', l.canonico, 'tipo', l.tipo, 'resultado', l.resultado,
      'documento', l.documento, 'situacao', l.situacao, 'recorte', l.recorte, 'origem', l.origem, 'criado_em', l.criado_em,
      'observacao', l.observacao,
      'estado', case when l.tipo <> 'analise' then 'nao_conta'
                     when e.situacao = 'devolvida' then 'devolvida'
                     when c.contado_em = p_entrega then 'contado'
                     when c.contado_em is not null then 'ja_contado'
                     else 'previsto' end,
      'contado_em', case when c.contado_em is null or c.contado_em = p_entrega then null
                         when v_forn then jsonb_build_object('outro', true)
                         else fn_car_entrega_rotulo(c.contado_em) end,
      'tambem_em', case when v_forn then '[]'::jsonb
                        else coalesce((select jsonb_agg(fn_car_entrega_rotulo(o.entrega_id)) from outros o where o.canonico = l.canonico), '[]'::jsonb) end,
      'n_outras', (select count(*) from outros o where o.canonico = l.canonico),
      'equivalente', l.canonico <> l.cod_imovel
                     or exists (select 1 from vw_car_canonico k2 where k2.canonico = l.canonico and k2.cod_imovel <> l.cod_imovel))
      order by l.cod_imovel), '[]'::jsonb)
    into v_im
    from lista l left join cont c on c.canonico = l.canonico;

  select jsonb_build_object(
    'registros', jsonb_array_length(v_im),
    'analisados', count(distinct x->>'canonico') filter (where x->>'tipo' = 'analise'),
    'contam', count(distinct x->>'canonico') filter (where x->>'estado' in ('contado','previsto')),
    'ja_contados', count(distinct x->>'canonico') filter (where x->>'estado' = 'ja_contado'
                     and not exists (select 1 from jsonb_array_elements(v_im) y where y->>'canonico' = x->>'canonico' and y->>'estado' in ('contado','previsto'))),
    'outros_tipos', count(*) filter (where x->>'tipo' <> 'analise'),
    'em_outras', count(distinct x->>'canonico') filter (where (x->>'n_outras')::int > 0 and x->>'tipo' = 'analise'))
    into v_res
    from jsonb_array_elements(v_im) x;

  return jsonb_build_object(
    'entrega', jsonb_build_object('id', e.id, 'numero_entrega', e.numero_entrega, 'situacao', e.situacao, 'produto_id', e.produto_id),
    'pode', v_p,
    'indicador', case when v_item.id is null then null else jsonb_build_object('id', v_item.id, 'indicador', v_item.indicador,
                   'unidade', v_item.unidade, 'meta', v_item.meta_numerica,
                   'confirmado', (select realizado_confirmado from vw_matriz_progresso where id = v_item.id),
                   'da_atividade', exists (select 1 from contratos c join atividade_matriz am on am.atividade_id = c.atividade_id
                                            where c.id = v_ct and am.matriz_item_id = v_item.id)) end,
    'contribuicao', (select jsonb_build_object('valor', m.valor, 'status', m.status, 'observacao', m.observacao)
                       from produto_matriz_contribuicao m
                      where m.produto_id = p_entrega and m.matriz_item_id = v_item.id and m.status <> 'rejeitado'
                      order by (m.status in ('confirmado','pendente')) desc, m.criado_em desc limit 1),
    'resumo', v_res,
    'imoveis', v_im,
    'anteriores', coalesce((select jsonb_agg(jsonb_build_object('entrega_id', e2.id, 'numero_entrega', e2.numero_entrega,
                         'situacao', e2.situacao, 'n', (select count(*) from car_analises x where x.entrega_id = e2.id and x.ativo))
                         order by e2.numero_entrega)
                      from contratos_produtos_entregas e2
                     where e2.produto_id = e.produto_id and e2.id <> e.id
                       and exists (select 1 from car_analises x where x.entrega_id = e2.id and x.ativo)), '[]'::jsonb),
    'equivalencias', case when v_forn then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'cod_a', q.cod_a,
                         'cod_b', q.cod_b, 'decisao', q.decisao, 'sobreposicao_pct', q.sobreposicao_pct, 'motivo', q.motivo,
                         'por', u.nome_completo, 'em', q.decidido_em) order by q.decidido_em desc)
                      from car_equivalencias q left join usuarios u on u.id = q.decidido_por
                     where q.ativo and (q.cod_a in (select cod_imovel from car_analises where entrega_id = p_entrega and ativo)
                                     or q.cod_b in (select cod_imovel from car_analises where entrega_id = p_entrega and ativo))), '[]'::jsonb) end);
end $$;
revoke execute on function public.fn_car_entrega_imoveis(uuid) from public, anon;
grant execute on function public.fn_car_entrega_imoveis(uuid) to authenticated;

-- Imóveis registrados nas outras entregas (só código e contorno) para a tela medir sobreposição
create or replace function public.fn_car_imoveis_vizinhos(p_entrega uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_p jsonb;
begin
  v_p := fn_car_pode(p_entrega);
  if not coalesce((v_p->>'ver')::boolean, false) or coalesce((v_p->>'fornecedor')::boolean, false) then
    raise exception 'CAR_ANALISE_SEM_ACESSO: sem acesso à conferência dos imóveis.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('cod', t.cod_imovel, 'deste', t.deste, 'encontrado', g.encontrado,
             'bbox', case when g.encontrado then jsonb_build_array(g.lon_min, g.lat_min, g.lon_max, g.lat_max) end, 'area_ha', g.area_ha))
      from (select ca.cod_imovel, bool_or(ca.entrega_id = p_entrega) as deste
              from car_analises ca where ca.ativo and (ca.tipo = 'analise' or ca.entrega_id = p_entrega)
             group by ca.cod_imovel) t
      left join car_imoveis_contorno g on g.cod_imovel = t.cod_imovel), '[]'::jsonb);
end $$;
revoke execute on function public.fn_car_imoveis_vizinhos(uuid) from public, anon;
grant execute on function public.fn_car_imoveis_vizinhos(uuid) to authenticated;

-- Grava o contorno lido do SICAR. p_itens: [{cod, encontrado, bbox:[lon_min,lat_min,lon_max,lat_max], area_ha}]
create or replace function public.fn_car_contornos_gravar(p_itens jsonb)
returns integer language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); it jsonb; v_cod text; v_enc boolean; b jsonb; v_n int := 0;
begin
  if v_uid is null or not (coalesce(fn_conf_pode_ver(v_uid), false)
       or exists (select 1 from atividade_responsaveis ar join usuarios u on u.id = ar.usuario_id
                   where ar.usuario_id = v_uid and ar.ativo and u.ativo)) then
    raise exception 'CAR_ANALISE_SEM_PERMISSAO: sem permissão para gravar contornos.' using errcode = '42501';
  end if;
  if jsonb_typeof(p_itens) is distinct from 'array' or jsonb_array_length(p_itens) > 3000 then
    raise exception 'CAR_ANALISE: lista de contornos inválida.';
  end if;
  for it in select * from jsonb_array_elements(p_itens) loop
    v_cod := upper(btrim(coalesce(it->>'cod', '')));
    if v_cod !~ '^[A-Z]{2}-[0-9]{7}-[0-9A-F]{32}$' then continue; end if;
    v_enc := coalesce((it->>'encontrado')::boolean, false);
    b := it->'bbox';
    if v_enc and (jsonb_typeof(b) is distinct from 'array' or jsonb_array_length(b) <> 4
        or (b->>0)::numeric not between -80 and -30 or (b->>2)::numeric not between -80 and -30
        or (b->>1)::numeric not between -35 and 6 or (b->>3)::numeric not between -35 and 6) then continue; end if;
    insert into car_imoveis_contorno (cod_imovel, encontrado, lon_min, lat_min, lon_max, lat_max, area_ha, atualizado_em, atualizado_por)
    values (v_cod, v_enc,
            case when v_enc then (b->>0)::numeric end, case when v_enc then (b->>1)::numeric end,
            case when v_enc then (b->>2)::numeric end, case when v_enc then (b->>3)::numeric end,
            case when v_enc then greatest(nullif(it->>'area_ha', '')::numeric, 0) end, now(), v_uid)
    on conflict (cod_imovel) do update
      set encontrado = excluded.encontrado, lon_min = excluded.lon_min, lat_min = excluded.lat_min, lon_max = excluded.lon_max,
          lat_max = excluded.lat_max, area_ha = excluded.area_ha, atualizado_em = now(), atualizado_por = v_uid;
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;
revoke execute on function public.fn_car_contornos_gravar(jsonb) from public, anon;
grant execute on function public.fn_car_contornos_gravar(jsonb) to authenticated;

-- Decide se dois códigos são o mesmo imóvel (coordenação/super_admin ou quem confere a Matriz)
create or replace function public.fn_car_equivalencia_decidir(p_cod1 text, p_cod2 text, p_decisao text, p_motivo text,
  p_sobreposicao numeric default null, p_area1 numeric default null, p_area2 numeric default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_a text; v_b text; v_c1 text := upper(btrim(coalesce(p_cod1, ''))); v_c2 text := upper(btrim(coalesce(p_cod2, '')));
  v_id uuid;
begin
  if v_uid is null or not (
       exists (select 1 from usuarios u where u.id = v_uid and u.ativo
                and (u.perfil = 'super_admin' or (u.perfil = 'coordenacao' and coalesce(fn_modulo_liberado('produtos'), false))))
       or exists (select 1 from produto_conferentes c join usuarios u on u.id = c.usuario_id
                   where c.usuario_id = v_uid and c.parte = 'matriz' and c.ativo and u.ativo)) then
    raise exception 'CAR_EQUIVALENCIA_SEM_PERMISSAO: só a coordenação ou quem confere a Matriz decide se dois cadastros são o mesmo imóvel.' using errcode = '42501';
  end if;
  if v_c1 !~ '^[A-Z]{2}-[0-9]{7}-[0-9A-F]{32}$' or v_c2 !~ '^[A-Z]{2}-[0-9]{7}-[0-9A-F]{32}$' or v_c1 = v_c2 then
    raise exception 'CAR_EQUIVALENCIA: informe dois códigos do CAR diferentes.';
  end if;
  if p_decisao not in ('mesmo_imovel','distintos') then raise exception 'CAR_EQUIVALENCIA: decisão inválida.'; end if;
  if length(btrim(coalesce(p_motivo, ''))) < 10 then raise exception 'CAR_EQUIVALENCIA: explique a decisão (10 letras ou mais).'; end if;
  if v_c1 < v_c2 then v_a := v_c1; v_b := v_c2; else v_a := v_c2; v_b := v_c1; end if;
  update car_equivalencias set ativo = false, inativado_por = v_uid, inativado_em = now(), motivo_inativa = 'Nova decisão'
   where cod_a = v_a and cod_b = v_b and ativo;
  insert into car_equivalencias (cod_a, cod_b, decisao, sobreposicao_pct, area_a_ha, area_b_ha, motivo, decidido_por)
  values (v_a, v_b, p_decisao, least(greatest(round(p_sobreposicao, 1), 0), 100),
          case when v_a = v_c1 then p_area1 else p_area2 end, case when v_a = v_c1 then p_area2 else p_area1 end,
          btrim(p_motivo), v_uid)
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'cod_a', v_a, 'cod_b', v_b, 'decisao', p_decisao);
end $$;
revoke execute on function public.fn_car_equivalencia_decidir(text, text, text, text, numeric, numeric, numeric) from public, anon;
grant execute on function public.fn_car_equivalencia_decidir(text, text, text, text, numeric, numeric, numeric) to authenticated;

-- ── 9. Registrar e retirar imóveis (regra de fn_car_pode; motivo depois da avaliação) ──
create or replace function public.fn_car_analises_registrar(p_entrega uuid, p_itens jsonb, p_motivo text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid(); v_p jsonb; it jsonb; v_mot text := nullif(btrim(coalesce(p_motivo, '')), '');
  v_cod text; v_tipo text; v_res text; v_ins int := 0; v_ign int := 0; v_obs text;
begin
  v_p := fn_car_pode(p_entrega);
  if not coalesce((v_p->>'registrar')::boolean, false) then
    raise exception 'CAR_ANALISE_SEM_PERMISSAO: em avaliação, quem avalia o contrato ou a coordenação registra os imóveis; depois da avaliação, só a coordenação.' using errcode = '42501';
  end if;
  if coalesce((v_p->>'motivo')::boolean, false) and length(coalesce(v_mot, '')) < 10 then
    raise exception 'CAR_ANALISE: a entrega já passou da avaliação — explique por que a lista muda agora (10 letras ou mais).';
  end if;
  if jsonb_typeof(p_itens) is distinct from 'array' or jsonb_array_length(p_itens) = 0 then
    raise exception 'CAR_ANALISE: lista de imóveis vazia ou inválida.';
  end if;
  if jsonb_array_length(p_itens) > 2000 then raise exception 'CAR_ANALISE: no máximo 2.000 imóveis por vez.'; end if;
  for it in select * from jsonb_array_elements(p_itens) loop
    v_cod := upper(btrim(coalesce(it->>'cod_imovel', '')));
    v_tipo := coalesce(nullif(it->>'tipo', ''), 'analise');
    v_res := nullif(it->>'resultado', '');
    if v_cod !~ '^[A-Z]{2}-[0-9]{7}-[0-9A-F]{32}$' then
      raise exception 'CAR_ANALISE: código do CAR inválido (%).', left(v_cod, 60);
    end if;
    if v_tipo not in ('analise','priorizacao','levantamento','acompanhamento','restauracao') then
      raise exception 'CAR_ANALISE: tipo de trabalho inválido (%).', left(v_tipo, 30);
    end if;
    if v_res is not null and v_res not in ('rat','notificacao','cancelamento','analisado') then
      raise exception 'CAR_ANALISE: resultado inválido (%).', left(v_res, 30);
    end if;
    if v_tipo = 'analise' and v_res is null then v_res := 'analisado'; end if;
    if exists (select 1 from car_analises where cod_imovel = v_cod and entrega_id = p_entrega and tipo = v_tipo and ativo) then
      v_ign := v_ign + 1; continue;
    end if;
    v_obs := nullif(left(btrim(coalesce(it->>'observacao', '')), 300), '');
    if v_mot is not null then v_obs := left(concat_ws(' · ', v_obs, 'Incluído depois da avaliação: ' || v_mot), 300); end if;
    insert into car_analises (cod_imovel, entrega_id, tipo, resultado, documento, situacao, recorte, area_ha,
                              app_recompor_ha, rl_recompor_ha, observacao, origem, criado_por)
    values (v_cod, p_entrega, v_tipo, case when v_tipo = 'analise' then v_res end,
            nullif(left(btrim(coalesce(it->>'documento', '')), 80), ''), nullif(left(btrim(coalesce(it->>'situacao', '')), 200), ''),
            nullif(left(btrim(coalesce(it->>'recorte', '')), 120), ''), nullif(it->>'area_ha', '')::numeric,
            nullif(it->>'app_recompor_ha', '')::numeric, nullif(it->>'rl_recompor_ha', '')::numeric,
            v_obs, 'tela', v_uid);
    v_ins := v_ins + 1;
  end loop;
  return jsonb_build_object('registrados', v_ins, 'ja_existiam', v_ign) || fn_car_analises_resumo_entrega(p_entrega);
end $$;
revoke execute on function public.fn_car_analises_registrar(uuid, jsonb, text) from public, anon;
grant execute on function public.fn_car_analises_registrar(uuid, jsonb, text) to authenticated;

-- assinatura antiga (carga de 28/11): atalho sem motivo
create or replace function public.fn_car_analises_registrar(p_entrega uuid, p_itens jsonb)
returns jsonb language sql security definer set search_path = public as $$
  select public.fn_car_analises_registrar(p_entrega, p_itens, null)
$$;
revoke execute on function public.fn_car_analises_registrar(uuid, jsonb) from public, anon;
grant execute on function public.fn_car_analises_registrar(uuid, jsonb) to authenticated;

create or replace function public.fn_car_analises_desativar(p_id uuid, p_motivo text)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_ent uuid;
begin
  select entrega_id into v_ent from car_analises where id = p_id and ativo;
  if v_ent is null then raise exception 'CAR_ANALISE: registro não encontrado ou já desativado.'; end if;
  if not coalesce((fn_car_pode(v_ent)->>'retirar')::boolean, false) then
    raise exception 'CAR_ANALISE_SEM_PERMISSAO: em avaliação, quem avalia o contrato ou a coordenação retira o imóvel; depois da avaliação, só a coordenação.' using errcode = '42501';
  end if;
  if length(btrim(coalesce(p_motivo, ''))) < 10 then
    raise exception 'CAR_ANALISE: explique o motivo (10 letras ou mais).';
  end if;
  update car_analises set ativo = false, inativado_por = v_uid, inativado_em = now(), motivo_inativa = btrim(p_motivo)
   where id = p_id and ativo;
end $$;
revoke execute on function public.fn_car_analises_desativar(uuid, text) from public, anon;
grant execute on function public.fn_car_analises_desativar(uuid, text) to authenticated;

-- ── 10. ROPA (TRAT-010: o código do CAR liga ao titular) ────────────────
update public.lgpd_tratamentos
   set tabelas = array(select distinct unnest(tabelas || array['car_equivalencias','car_imoveis_contorno']) order by 1)
 where codigo = 'TRAT-010';

-- ── 11. Primeira conta: a contribuição de cada entrega passa a ser a calculada ──
select public.fn_car_matriz_sincronizar();

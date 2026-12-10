-- Parte B2 do plano docs/contratos/plano-cancelamento-e-cambio.md: LANÇAR a variação cambial do TDR no saldo.
-- Decisões do dono (10/12/2026): dois sentidos; retroativo aos TDRs já fechados (regularização única do
-- super_admin, com motivo); automático quando o TDR fecha; sem câmbio da UNESCO não lança e vira tarefa do
-- Financeiro "Informar câmbio da UNESCO"; aviso no sino à coordenação, aos responsáveis da atividade e ao
-- Financeiro; |variação| < US$ 1 não lança; sem aprovação por valor.
--
-- Variação (vw_tdr_variacao_cambial) = (US$ do TDR + excedente) − US$ pago (câmbio UNESCO) − US$ liberado.
--   negativa = o mesmo real custou mais dólar: a atividade gastou mais do que o TDR reservou ⇒ débito a mais;
--   positiva = sobra presa no TDR ⇒ débito a menos (volta ao saldo livre).
-- O ajuste entra NUM lugar só, o débito do razão (vw_orcamento_debitos.debito_usd = … − variação), e daí chega
-- às fontes (PEPS), ao fn_cob_livre (trava de TDR e cobertura), ao fn_rem_validar e ao extrato. O painel
-- (vw_saldo_atividade) faz a mesma conta: saldo livre + variação; comprometido = TDRs + excedente − variação.
-- Fica congelado em tdr_ajustes_cambiais (imutável; correção = linha revertida + linha nova).

create table if not exists public.tdr_ajustes_cambiais (
  id               uuid primary key default gen_random_uuid(),
  tdr_id           uuid not null references public.tdrs(id),
  atividade_id     uuid not null references public.atividades(id),
  variacao_usd     numeric(14,2) not null,
  compromisso_usd  numeric(14,2) not null,
  pago_usd         numeric(14,2) not null,
  pago_brl         numeric(14,2) not null,
  liberado_usd     numeric(14,2) not null,
  contratos        text,
  origem           text not null check (origem in ('automatico','regularizacao')),
  motivo           text not null,
  status           text not null default 'ativo' check (status in ('ativo','revertido')),
  criado_por       uuid references public.usuarios(id),
  criado_em        timestamptz not null default now(),
  revertido_em     timestamptz,
  revertido_por    uuid references public.usuarios(id),
  motivo_reversao  text,
  substituido_por  uuid references public.tdr_ajustes_cambiais(id) deferrable initially deferred
);

comment on table public.tdr_ajustes_cambiais is
  'Variação cambial do TDR lançada no saldo (B2). Uma linha ativa por TDR; valores congelados; correção = revertido + nova. '
  'Escrita só por fn_tdr_ajuste_cambial_avaliar (sem policy nem grant).';

create unique index if not exists tdr_ajustes_cambiais_ativo_uk
  on public.tdr_ajustes_cambiais (tdr_id) where status = 'ativo';
create index if not exists tdr_ajustes_cambiais_atividade_ix
  on public.tdr_ajustes_cambiais (atividade_id) where status = 'ativo';

alter table public.tdr_ajustes_cambiais enable row level security;
revoke all on public.tdr_ajustes_cambiais from public, anon, authenticated;

-- Imutável: só vira "revertido", uma vez, pela função (chave dima.ajuste_cambial).
create or replace function public.fn_trg_ajuste_cambial_guarda()
returns trigger language plpgsql set search_path = public as $$
begin
  if coalesce(current_setting('dima.ajuste_cambial', true), '') <> 'rpc' then
    raise exception 'AJUSTE_CAMBIAL_IMUTAVEL: o ajuste cambial só muda pela regra da variação cambial.';
  end if;
  -- Dois passos permitidos: ativo → revertido; e, depois, ligar o revertido ao ajuste que o substituiu (uma vez).
  if old.status = 'revertido' and new.status = 'revertido' and old.substituido_por is null and new.substituido_por is not null
     and (new.revertido_em, new.revertido_por, new.motivo_reversao) is not distinct from (old.revertido_em, old.revertido_por, old.motivo_reversao) then
    null;
  elsif old.status <> 'ativo' or new.status <> 'revertido'
     or (new.tdr_id, new.atividade_id, new.variacao_usd, new.compromisso_usd, new.pago_usd, new.pago_brl,
         new.liberado_usd, new.origem, new.motivo, new.criado_por, new.criado_em)
        is distinct from
        (old.tdr_id, old.atividade_id, old.variacao_usd, old.compromisso_usd, old.pago_usd, old.pago_brl,
         old.liberado_usd, old.origem, old.motivo, old.criado_por, old.criado_em) then
    raise exception 'AJUSTE_CAMBIAL_IMUTAVEL: valores do ajuste não mudam; só a reversão é permitida.';
  end if;
  return new;
end $$;
revoke execute on function public.fn_trg_ajuste_cambial_guarda() from public, anon, authenticated;

create or replace trigger trg_ajuste_cambial_guarda
  before update on public.tdr_ajustes_cambiais
  for each row execute function public.fn_trg_ajuste_cambial_guarda();

-- ── Razão: débito com a variação ─────────────────────────────────────────────────────────────────
create or replace view public.vw_orcamento_debitos as
 SELECT a.id AS atividade_id,
    (COALESCE(t.planejado, (0)::numeric))::numeric(14,2) AS tdr_planejado_usd,
    (COALESCE(t.reserva_direta, (0)::numeric))::numeric(14,2) AS reserva_execucao_direta_usd,
    (COALESCE(d.direta, (0)::numeric))::numeric(14,2) AS execucao_direta_realizada_usd,
    (COALESCE(p.ct_sem_tdr, (0)::numeric))::numeric(14,2) AS pagamentos_contrato_sem_tdr_usd,
    (((((COALESCE(t.planejado, (0)::numeric) + GREATEST(COALESCE(t.reserva_direta, (0)::numeric), COALESCE(d.direta, (0)::numeric))) + COALESCE(p.ct_sem_tdr, (0)::numeric)) + COALESCE(e.excedente, (0)::numeric))
      - COALESCE(vc.variacao, (0)::numeric)))::numeric(14,2) AS debito_usd,
    COALESCE(t.sem_usd, (0)::bigint) AS tdrs_sem_valor_usd,
    (COALESCE(e.excedente, (0)::numeric))::numeric(14,2) AS contratos_excedente_usd,
    (COALESCE(vc.variacao, (0)::numeric))::numeric(14,2) AS variacao_cambial_usd
   FROM (((((atividades a
     LEFT JOIN LATERAL ( SELECT sum(x.valor_usd) FILTER (WHERE (NOT x.execucao_direta)) AS planejado,
            sum(x.valor_usd) FILTER (WHERE x.execucao_direta) AS reserva_direta,
            count(*) FILTER (WHERE (x.valor_usd IS NULL)) AS sem_usd
           FROM tdrs x
          WHERE ((x.atividade_id = a.id) AND (x.status <> 'cancelado'::status_tdr))) t ON (true))
     LEFT JOIN LATERAL ( SELECT sum(ef.valor_usd) FILTER (WHERE ((ef.contrato_id IS NULL) AND ((ef.tdr_id IS NULL) OR td.execucao_direta))) AS direta
           FROM (execucao_financeira ef
             LEFT JOIN tdrs td ON ((td.id = ef.tdr_id)))
          WHERE ((ef.atividade_id = a.id) AND (ef.situacao <> 'cancelado'::situacao_financeiro))) d ON (true))
     LEFT JOIN LATERAL ( SELECT sum(GREATEST((0)::numeric, (q.pago - COALESCE(q.exc, (0)::numeric)))) AS ct_sem_tdr
           FROM ( SELECT ef.contrato_id,
                    sum(ef.valor_usd) AS pago,
                    ( SELECT sum(cc.delta_usd) AS sum
                           FROM contrato_coberturas cc
                          WHERE (cc.grupo = ef.contrato_id)) AS exc
                   FROM (execucao_financeira ef
                     JOIN contratos c ON ((c.id = ef.contrato_id)))
                  WHERE ((ef.atividade_id = a.id) AND (ef.situacao <> 'cancelado'::situacao_financeiro) AND (c.tdr_id IS NULL))
                  GROUP BY ef.contrato_id) q) p ON (true))
     LEFT JOIN LATERAL ( SELECT sum(cc.delta_usd) AS excedente
           FROM contrato_coberturas cc
          WHERE (cc.atividade_id = a.id)) e ON (true))
     LEFT JOIN LATERAL ( SELECT sum(aj.variacao_usd) AS variacao
           FROM tdr_ajustes_cambiais aj
          WHERE ((aj.atividade_id = a.id) AND (aj.status = 'ativo'::text))) vc ON (true));

-- ── Painel: mesma conta ──────────────────────────────────────────────────────────────────────────
create or replace view public.vw_saldo_atividade as
 SELECT a.id,
    a.codigo,
    a.nome_pt,
    a.orcamento_usd,
    ((x.tdrs + x.exc) - x.var) AS comprometido_usd,
    x.pago AS pago_usd,
    x.apagar AS a_pagar_usd,
    x.n_tdrs AS tdrs_count,
    (((a.orcamento_usd - (x.tdrs + x.exc)) + x.lib) + x.var) AS saldo_livre_usd,
    ((a.orcamento_usd - x.pago) - x.apagar) AS saldo_disponivel_usd,
        CASE
            WHEN (a.orcamento_usd > (0)::numeric) THEN round((((((x.tdrs + x.exc) - x.lib) - x.var) / a.orcamento_usd) * (100)::numeric), 1)
            ELSE (0)::numeric
        END AS pct_comprometido,
        CASE
            WHEN (a.orcamento_usd > (0)::numeric) THEN round(((x.pago / a.orcamento_usd) * (100)::numeric), 1)
            ELSE (0)::numeric
        END AS pct_pago,
        CASE
            WHEN (a.orcamento_usd > (0)::numeric) THEN round(((x.apagar / a.orcamento_usd) * (100)::numeric), 1)
            ELSE (0)::numeric
        END AS pct_a_pagar,
        CASE
            WHEN (a.orcamento_usd = (0)::numeric) THEN 'sem_orcamento'::text
            WHEN ((((x.tdrs + x.exc) - x.lib) - x.var) > a.orcamento_usd) THEN 'extrapolado'::text
            WHEN ((((x.tdrs + x.exc) - x.lib) - x.var) >= (a.orcamento_usd * 0.95)) THEN 'critico'::text
            WHEN ((((x.tdrs + x.exc) - x.lib) - x.var) >= (a.orcamento_usd * 0.75)) THEN 'atencao'::text
            ELSE 'ok'::text
        END AS status_saldo,
    x.lib AS liberado_usd,
    x.exc AS excedente_contrato_usd,
    x.var AS variacao_cambial_usd
   FROM (atividades a
     CROSS JOIN LATERAL ( SELECT COALESCE(( SELECT sum(t.valor_usd) AS sum
                   FROM tdrs t
                  WHERE ((t.atividade_id = a.id) AND (t.status <> 'cancelado'::status_tdr))), (0)::numeric) AS tdrs,
            COALESCE(( SELECT count(*) AS count
                   FROM tdrs t
                  WHERE ((t.atividade_id = a.id) AND (t.status <> 'cancelado'::status_tdr))), (0)::bigint) AS n_tdrs,
            COALESCE(( SELECT sum(ef.valor_usd) AS sum
                   FROM execucao_financeira ef
                  WHERE ((ef.atividade_id = a.id) AND (ef.situacao = 'pago'::situacao_financeiro))), (0)::numeric) AS pago,
            COALESCE(( SELECT sum(ef.valor_usd) AS sum
                   FROM execucao_financeira ef
                  WHERE ((ef.atividade_id = a.id) AND (ef.situacao = 'a_pagar'::situacao_financeiro))), (0)::numeric) AS apagar,
            COALESCE(( SELECT sum(ce.valor_liberado_usd) AS sum
                   FROM contrato_encerramentos ce
                  WHERE ((ce.atividade_id = a.id) AND (ce.status = 'ativo'::text))), (0)::numeric) AS lib,
            COALESCE(( SELECT sum(cc.delta_usd) AS sum
                   FROM contrato_coberturas cc
                  WHERE (cc.atividade_id = a.id)), (0)::numeric) AS exc,
            COALESCE(( SELECT sum(aj.variacao_usd) AS sum
                   FROM tdr_ajustes_cambiais aj
                  WHERE ((aj.atividade_id = a.id) AND (aj.status = 'ativo'::text))), (0)::numeric) AS var) x);

-- Resumo do razão: a variação também aparece como coluna (o débito já a inclui).
create or replace view public.vw_orcamento_atividade as
 SELECT a.id AS atividade_id,
    a.codigo,
    a.nome_pt,
    a.resultado_id,
    a.orcamento_original_usd,
    a.orcamento_usd AS orcamento_vigente_usd,
    (COALESCE(c.orcamentario, (0)::numeric))::numeric(14,2) AS orcamento_razao_usd,
    (COALESCE(c.liberado, (0)::numeric))::numeric(14,2) AS liberado_usd,
    (COALESCE(c.total, (0)::numeric))::numeric(14,2) AS creditos_usd,
    d.tdr_planejado_usd,
    d.reserva_execucao_direta_usd,
    d.execucao_direta_realizada_usd,
    d.pagamentos_contrato_sem_tdr_usd,
    d.debito_usd,
    d.tdrs_sem_valor_usd,
    ((COALESCE(c.total, (0)::numeric) - d.debito_usd))::numeric(14,2) AS saldo_usd,
    (COALESCE(s.disponivel, (0)::numeric))::numeric(14,2) AS disponivel_fontes_usd,
    (GREATEST((0)::numeric, (d.debito_usd - COALESCE(c.total, (0)::numeric))))::numeric(14,2) AS deficit_usd,
    round(v.saldo_livre_usd, 2) AS saldo_livre_painel_usd,
    (COALESCE(s.reservado, (0)::numeric))::numeric(14,2) AS reservado_usd,
    (COALESCE(s.livre, (0)::numeric))::numeric(14,2) AS remanejavel_usd,
    d.contratos_excedente_usd,
    (COALESCE(k.n, (0)::bigint))::integer AS contratos_aguardando,
    (COALESCE(k.deficit, (0)::numeric))::numeric(14,2) AS cobertura_pendente_usd,
    d.variacao_cambial_usd
   FROM (((((atividades a
     JOIN vw_orcamento_debitos d ON ((d.atividade_id = a.id)))
     LEFT JOIN vw_saldo_atividade v ON ((v.id = a.id)))
     LEFT JOIN LATERAL ( SELECT sum(f.valor_usd) FILTER (WHERE f.orcamentaria) AS orcamentario,
            sum(f.valor_usd) FILTER (WHERE (NOT f.orcamentaria)) AS liberado,
            sum(f.valor_usd) AS total
           FROM orcamento_fontes f
          WHERE (f.atividade_id = a.id)) c ON (true))
     LEFT JOIN LATERAL ( SELECT sum(fs.disponivel_usd) AS disponivel,
            sum(fs.reservado_usd) AS reservado,
            sum(fs.livre_usd) AS livre
           FROM vw_orcamento_fontes_saldo fs
          WHERE (fs.atividade_id = a.id)) s ON (true))
     LEFT JOIN LATERAL ( SELECT count(DISTINCT cc.contrato_id) AS n,
            sum(cc.deficit_usd) AS deficit
           FROM contrato_coberturas cc
          WHERE ((cc.atividade_id = a.id) AND (cc.situacao = 'aguardando'::text))) k ON (true));

-- ── Variação por TDR: + o ajuste lançado (colunas no fim) ─────────────────────────────────────────
create or replace view public.vw_tdr_variacao_cambial as
with ptax as (
  select p.ptax_venda from public.cotacoes_ptax p order by p.data desc limit 1
), base as (
  select t.id as tdr_id, t.numero as tdr_numero, t.atividade_id, t.status::text as tdr_status,
         coalesce(t.valor_brl, 0) as tdr_brl, coalesce(t.valor_usd, 0) as tdr_usd
    from public.tdrs t
   where t.status::text <> 'cancelado'
     and not coalesce(t.execucao_direta, false)
     and exists (select 1 from public.contratos c where c.tdr_id = t.id and c.status::text <> 'cancelado')
), cal as (
  select b.*, a.codigo as atividade_codigo,
         k.n_contratos, k.n_em_execucao, k.contratos,
         coalesce(cob.excedente_usd, 0) as excedente_usd,
         coalesce(pg.pago_brl, 0) as pago_brl, coalesce(pg.pago_usd, 0) as pago_usd,
         coalesce(pg.n_sem_cambio_unesco, 0) as n_sem_cambio_unesco, pg.ultimo_pagamento,
         coalesce(ap.a_pagar_brl, 0) as a_pagar_brl, coalesce(ap.a_pagar_n, 0) as a_pagar_n,
         coalesce(ap.a_pagar_usd, 0) as a_pagar_usd_estimado,
         coalesce(lib.liberado_brl, 0) as liberado_brl, coalesce(lib.liberado_usd, 0) as liberado_usd
    from base b
    join public.atividades a on a.id = b.atividade_id
    cross join lateral (
      select count(*) filter (where c.status::text <> 'cancelado')::int as n_contratos,
             count(*) filter (where c.status::text in ('vigente','suspenso','aguardando_cobertura'))::int as n_em_execucao,
             string_agg(c.numero || ' (' || c.status::text || ')', ', ' order by c.numero)
               filter (where c.status::text <> 'cancelado') as contratos
        from public.contratos c where c.tdr_id = b.tdr_id
    ) k
    left join lateral (
      select sum(cc.delta_usd) as excedente_usd
        from public.contrato_coberturas cc join public.contratos c on c.id = cc.contrato_id
       where c.tdr_id = b.tdr_id
    ) cob on true
    left join lateral (
      select sum(ef.valor_brl) as pago_brl,
             sum(coalesce(ef.valor_usd_unesco, ef.valor_usd,
                          ef.valor_brl / nullif((select ptax_venda from ptax), 0))) as pago_usd,
             (count(*) filter (where ef.valor_usd_unesco is null and ef.valor_brl <> 0))::int as n_sem_cambio_unesco,
             max(ef.dt_pagamento) as ultimo_pagamento
        from public.execucao_financeira ef join public.contratos c on c.id = ef.contrato_id
       where c.tdr_id = b.tdr_id and ef.situacao = 'pago'
    ) pg on true
    left join lateral (
      select sum(ef.valor_brl) as a_pagar_brl, count(*)::int as a_pagar_n,
             sum(coalesce(ef.valor_usd, ef.valor_brl / nullif((select ptax_venda from ptax), 0))) as a_pagar_usd
        from public.execucao_financeira ef join public.contratos c on c.id = ef.contrato_id
       where c.tdr_id = b.tdr_id and ef.situacao = 'a_pagar'
    ) ap on true
    left join lateral (
      select sum(e.valor_liberado_brl) as liberado_brl, sum(e.valor_liberado_usd) as liberado_usd
        from public.contrato_encerramentos e
       where e.status = 'ativo'
         and (e.tdr_id = b.tdr_id
              or e.contrato_id in (select c.id from public.contratos c where c.tdr_id = b.tdr_id))
    ) lib on true
)
select cal.*,
       round(cal.tdr_usd + cal.excedente_usd, 2) as compromisso_usd,
       case when cal.n_em_execucao > 0 then 'em_execucao'
            when cal.a_pagar_n > 0 then 'aguardando_pagamento'
            else 'fechado' end as situacao,
       case when cal.n_em_execucao > 0 then null
            else round(cal.tdr_usd + cal.excedente_usd - cal.pago_usd - cal.liberado_usd, 2) end as variacao_usd,
       case when cal.n_em_execucao > 0 then null
            else round(cal.tdr_usd + cal.excedente_usd - cal.pago_usd - cal.liberado_usd - cal.a_pagar_usd_estimado, 2)
       end as variacao_prevista_usd,
       (cal.n_sem_cambio_unesco > 0 or cal.a_pagar_n > 0) as estimada,
       aj.id as ajuste_id, aj.variacao_usd as ajuste_usd, aj.criado_em as ajuste_em, aj.origem as ajuste_origem
  from cal
  left join public.tdr_ajustes_cambiais aj on aj.tdr_id = cal.tdr_id and aj.status = 'ativo';

revoke all on public.vw_tdr_variacao_cambial from public, anon, authenticated;

-- ── Peças da regra ───────────────────────────────────────────────────────────────────────────────
-- Tipo do sino: o próprio depois do _sql_editor; antes, cai no 'tdr_aprovado' (como a Parte A).
create or replace function public.fn_tdr_ajuste_tipo_aviso()
returns text language sql stable security definer set search_path = public as $$
  select case when exists (select 1 from pg_constraint
                            where conrelid = 'public.notificacoes'::regclass and contype = 'c'
                              and pg_get_constraintdef(oid) like '%tdr_ajuste_cambial%')
              then 'tdr_ajuste_cambial' else 'tdr_aprovado' end
$$;
revoke execute on function public.fn_tdr_ajuste_tipo_aviso() from public, anon, authenticated;

create or replace function public.fn_tdr_ajuste_destinatarios(p_atividades uuid[])
returns setof uuid language sql stable security definer set search_path = public as $$
  select u.id from public.usuarios u
   where u.ativo and (
         u.perfil = 'coordenacao'
      or (u.perfil = 'financeiro' and public.fn_usuario_modulo(u.id, 'financeiro'))
      or exists (select 1 from public.atividade_responsaveis r
                  where r.usuario_id = u.id and r.ativo and r.atividade_id = any(p_atividades)))
$$;
revoke execute on function public.fn_tdr_ajuste_destinatarios(uuid[]) from public, anon, authenticated;

create or replace function public.fn_usd_br(p numeric)
returns text language sql immutable set search_path = public as $$
  select 'US$ ' || translate(to_char(p, 'FM999,999,990.00'), ',.', '.,')
$$;
revoke execute on function public.fn_usd_br(numeric) from public, anon;
grant execute on function public.fn_usd_br(numeric) to authenticated;

-- Avalia um TDR e deixa o ajuste certo: lança, recalcula (reverte + novo), reverte ou trava por falta de câmbio.
-- Idempotente. p_avisar = false na regularização (o aviso sai num resumo só).
create or replace function public.fn_tdr_ajuste_cambial_avaliar(p_tdr uuid, p_origem text default 'automatico',
                                                                p_motivo text default null, p_avisar boolean default true)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v       record;
  a       tdr_ajustes_cambiais%rowtype;
  v_uid   uuid := (select u.id from usuarios u where u.id = auth.uid() and u.ativo);
  v_novo  uuid;
  v_tar   uuid;
  v_autor uuid;
  v_resp  uuid[];
  v_txt   text;
  v_tit   text;
  v_pend  text;
  v_acao  text := 'nada';
  v_livre numeric;
begin
  if p_tdr is null then return jsonb_build_object('acao', 'nada'); end if;
  select * into v from vw_tdr_variacao_cambial where tdr_id = p_tdr;
  select * into a from tdr_ajustes_cambiais where tdr_id = p_tdr and status = 'ativo' for update;
  select t.id into v_tar from tarefas t
   where t.entidade_tipo = 'tdr_ajuste_cambial' and t.entidade_id = p_tdr and t.status not in ('concluida','cancelada')
   order by t.criado_em desc limit 1;

  perform set_config('dima.ajuste_cambial', 'rpc', true);

  -- 1. Não está mais fechado (contrato reaberto, pagamento a pagar, TDR cancelado ou sem contrato): sai do saldo.
  if v.tdr_id is null or v.situacao <> 'fechado' then
    if a.id is not null then
      update tdr_ajustes_cambiais
         set status = 'revertido', revertido_em = now(), revertido_por = v_uid,
             motivo_reversao = 'O TDR deixou de estar fechado ('
               || coalesce(v.situacao, 'sem contrato ativo ou cancelado') || '): a variação sai do saldo até ele fechar de novo.'
       where id = a.id;
      v_acao := 'revertido';
    end if;
    if v_tar is not null then
      perform fn_lic_fechar_tarefa(v_tar, 'cancelada', v_uid,
        'O TDR deixou de estar fechado; a variação cambial será calculada quando ele fechar de novo.');
    end if;
  -- 2. Fechado, mas com pagamento sem câmbio da UNESCO: não lança; tarefa para o Financeiro.
  elsif v.n_sem_cambio_unesco > 0 then
    v_acao := 'aguardando_cambio';
    if v_tar is null then
      select string_agg('contrato ' || c.numero || ': R$ ' || translate(to_char(ef.valor_brl, 'FM999,999,990.00'), ',.', '.,')
                        || coalesce(' pago em ' || to_char(ef.dt_pagamento, 'DD/MM/YYYY'), ''), '; ' order by ef.dt_pagamento)
        into v_pend
        from execucao_financeira ef join contratos c on c.id = ef.contrato_id
       where c.tdr_id = p_tdr and ef.situacao = 'pago' and ef.valor_usd_unesco is null and ef.valor_brl <> 0;
      select array_agg(u.id) into v_resp from usuarios u
       where u.ativo and u.perfil = 'financeiro' and fn_usuario_modulo(u.id, 'financeiro');
      if v_resp is null then
        select array_agg(u.id) into v_resp from usuarios u where u.ativo and u.perfil = 'super_admin';
      end if;
      v_autor := coalesce(v_uid, (select u.id from usuarios u where u.ativo and u.perfil = 'super_admin'
                                   order by u.criado_em limit 1));
      v_tit := 'Informar câmbio da UNESCO — TDR ' || v.tdr_numero;
      v_txt := 'O TDR ' || v.tdr_numero || ' (atividade ' || v.atividade_codigo || ') fechou: os contratos terminaram e não há nada a pagar. '
            || 'Falta o câmbio da UNESCO em ' || v.n_sem_cambio_unesco || ' pagamento(s): ' || coalesce(v_pend, '—') || '. '
            || 'Registre o câmbio no Financeiro (comprovante da UNESCO). Quando o último for gravado, a variação cambial '
            || 'do TDR entra sozinha no saldo da atividade e esta tarefa se conclui.';
      if v_resp is not null and v_autor is not null then
        insert into tarefas (titulo, descricao, prioridade, dt_inicio, dt_prazo, entidade_tipo, entidade_id,
                             atividade_id, criado_por, tipo)
        values (v_tit, v_txt, 'media', fn_hoje_acre(), fn_hoje_acre() + 10, 'tdr_ajuste_cambial', p_tdr,
                v.atividade_id, v_autor, 'outras')
        returning id into v_tar;
        insert into tarefa_participantes (tarefa_id, usuario_id, papel)
          select v_tar, x, 'responsavel' from unnest(v_resp) x on conflict do nothing;
        insert into notificacoes (usuario_id, tipo, titulo, mensagem, lida, link, entidade_tipo, entidade_id)
          select x, 'tarefa_atribuida', v_tit, left(v_txt, 300), false, 'tarefas.html?tarefa=' || v_tar, 'tarefas', v_tar
            from unnest(v_resp) x where x is distinct from v_uid;
        perform fn_tarefa_email_enfileirar(v_tar, 'atribuicao', null);
      end if;
    end if;
  else
    -- 3. Fechado e com todos os câmbios: lança, recalcula ou ignora (< US$ 1).
    if v_tar is not null then
      perform fn_lic_fechar_tarefa(v_tar, 'concluida', v_uid,
        'Câmbio da UNESCO registrado em todos os pagamentos; a variação cambial do TDR foi calculada.');
    end if;
    if a.id is not null and a.variacao_usd = v.variacao_usd then
      v_acao := 'nada';
    elsif abs(v.variacao_usd) < 1 then
      if a.id is not null then
        update tdr_ajustes_cambiais
           set status = 'revertido', revertido_em = now(), revertido_por = v_uid,
               motivo_reversao = 'Recalculada: a variação ficou abaixo de US$ 1 (' || fn_usd_br(v.variacao_usd) || ') e não é lançada.'
         where id = a.id;
        v_acao := 'revertido';
      else
        v_acao := 'ignorado';
      end if;
    else
      v_novo := gen_random_uuid();
      -- O antigo sai antes (um ajuste ativo por TDR); depois de gravar o novo, o antigo passa a apontar para ele.
      if a.id is not null then
        update tdr_ajustes_cambiais
           set status = 'revertido', revertido_em = now(), revertido_por = v_uid,
               motivo_reversao = 'Recalculada: ' || fn_usd_br(a.variacao_usd) || ' → ' || fn_usd_br(v.variacao_usd) || '.'
         where id = a.id;
      end if;
      insert into tdr_ajustes_cambiais (id, tdr_id, atividade_id, variacao_usd, compromisso_usd, pago_usd, pago_brl,
                                        liberado_usd, contratos, origem, motivo, criado_por)
      values (v_novo, p_tdr, v.atividade_id, v.variacao_usd, v.compromisso_usd, round(v.pago_usd, 2), round(v.pago_brl, 2),
              round(v.liberado_usd, 2), v.contratos, coalesce(p_origem, 'automatico'),
              coalesce(nullif(btrim(p_motivo), ''),
                       case when a.id is null then 'TDR fechado: contratos encerrados e pagamentos com o câmbio da UNESCO.'
                            else 'Recalculada depois de mudança nos pagamentos, nas liberações ou no TDR.' end),
              v_uid);
      if a.id is not null then
        update tdr_ajustes_cambiais set substituido_por = v_novo where id = a.id;
        v_acao := 'recalculado';
      else
        v_acao := 'lancado';
      end if;
    end if;
  end if;

  perform set_config('dima.ajuste_cambial', '', true);

  if v_acao in ('lancado','recalculado','revertido') then
    perform fn_cob_reavaliar(coalesce(v.atividade_id, a.atividade_id));
    if p_avisar then
      select s.saldo_livre_usd into v_livre from vw_saldo_atividade s where s.id = coalesce(v.atividade_id, a.atividade_id);
      v_tit := 'Variação cambial do TDR ' || coalesce(v.tdr_numero, (select numero from tdrs where id = p_tdr))
            || case v_acao when 'lancado' then ' lançada no saldo' when 'recalculado' then ' recalculada' else ' retirada do saldo' end;
      v_txt := case when v_acao = 'revertido'
                    then 'O ajuste de ' || fn_usd_br(a.variacao_usd) || ' saiu do saldo da atividade '
                         || coalesce(v.atividade_codigo, (select codigo from atividades where id = a.atividade_id)) || '.'
                    else 'Pago ' || fn_usd_br(round(v.pago_usd, 2)) || ' (câmbio da UNESCO) e liberado '
                         || fn_usd_br(round(v.liberado_usd, 2)) || ' contra ' || fn_usd_br(v.compromisso_usd) || ' reservados no TDR: '
                         || case when v.variacao_usd < 0
                                 then 'gastou-se ' || fn_usd_br(abs(v.variacao_usd)) || ' a mais, que saem do saldo livre'
                                 else 'sobraram ' || fn_usd_br(v.variacao_usd) || ', que voltam ao saldo livre' end
                         || ' da atividade ' || v.atividade_codigo || '.' end
            || coalesce(' Saldo livre agora: ' || fn_usd_br(round(v_livre, 2)) || '.', '');
      insert into notificacoes (usuario_id, tipo, titulo, mensagem, link, entidade_tipo, entidade_id)
      select d, fn_tdr_ajuste_tipo_aviso(), v_tit, left(v_txt, 500), 'relatorios.html?rel=Or5', 'tdr', p_tdr
        from fn_tdr_ajuste_destinatarios(array[coalesce(v.atividade_id, a.atividade_id)]) d
       where d is distinct from v_uid;
    end if;
  end if;

  return jsonb_build_object('acao', v_acao, 'tdr_id', p_tdr, 'tdr', v.tdr_numero, 'atividade', v.atividade_codigo,
                            'variacao_usd', v.variacao_usd, 'ajuste_id', v_novo);
end $$;
revoke execute on function public.fn_tdr_ajuste_cambial_avaliar(uuid, text, text, boolean) from public, anon, authenticated;

-- Regularização única (decisão 3): lança de uma vez os TDRs já fechados. Super_admin com motivo, ou SQL Editor.
create or replace function public.fn_tdr_ajuste_cambial_regularizar(p_motivo text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r       record;
  v_res   jsonb;
  v_lista jsonb := '[]'::jsonb;
  v_atv   uuid[] := '{}';
  v_n     integer := 0;
  v_tot   numeric := 0;
  v_uid   uuid := auth.uid();
  v_txt   text;
begin
  if v_uid is not null and coalesce(fn_perfil_atual()::text, '') <> 'super_admin' then
    raise exception 'AJUSTE_SEM_PERMISSAO: só o super_admin regulariza a variação cambial.' using errcode = '42501';
  end if;
  if length(btrim(coalesce(p_motivo, ''))) < 20 then
    raise exception 'AJUSTE_MOTIVO: escreva o motivo da regularização (20 letras ou mais).';
  end if;
  for r in select x.tdr_id from vw_tdr_variacao_cambial x
            where x.situacao = 'fechado' and x.ajuste_id is null order by x.atividade_codigo, x.tdr_numero loop
    v_res := fn_tdr_ajuste_cambial_avaliar(r.tdr_id, 'regularizacao', 'Regularização: ' || btrim(p_motivo), false);
    v_lista := v_lista || v_res;
    if v_res->>'acao' = 'lancado' then
      v_n := v_n + 1;
      v_tot := v_tot + (v_res->>'variacao_usd')::numeric;
      v_atv := v_atv || (select atividade_id from tdrs where id = r.tdr_id);
    end if;
  end loop;
  if v_n > 0 then
    v_txt := v_n || ' TDR(s) fechado(s) tiveram a variação cambial lançada no saldo: total ' || fn_usd_br(v_tot)
          || case when v_tot < 0 then ' (gasto a mais, sai do saldo livre).' else ' (sobra, volta ao saldo livre).' end
          || ' Detalhe no relatório Or5.';
    insert into notificacoes (usuario_id, tipo, titulo, mensagem, link, entidade_tipo, entidade_id)
    select d, fn_tdr_ajuste_tipo_aviso(), 'Variação cambial dos TDRs fechados lançada no saldo', v_txt,
           'relatorios.html?rel=Or5', 'tdr', null
      from fn_tdr_ajuste_destinatarios(v_atv) d
     where d is distinct from v_uid;
  end if;
  return jsonb_build_object('lancados', v_n, 'total_usd', v_tot, 'tdrs', v_lista);
end $$;
revoke execute on function public.fn_tdr_ajuste_cambial_regularizar(text) from public, anon;
grant execute on function public.fn_tdr_ajuste_cambial_regularizar(text) to authenticated;

-- ── Gatilhos: avaliar no fim da transação (deferido), quando o TDR pode ter fechado ou mudado ─────
-- Um erro aqui nunca desfaz a ação de quem trabalhou: vira aviso e o auditor aponta o TDR "fora do saldo".
create or replace function public.fn_trg_ajuste_cambial()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_tdrs uuid[] := '{}';
  t uuid;
  n jsonb := case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) else '{}'::jsonb end;
  o jsonb := case when tg_op = 'INSERT' then '{}'::jsonb else to_jsonb(old) end;
begin
  if tg_table_name = 'tdrs' then
    v_tdrs := array[coalesce((n->>'id')::uuid, (o->>'id')::uuid)];
  elsif tg_table_name = 'contratos' then
    v_tdrs := array[(n->>'tdr_id')::uuid, (o->>'tdr_id')::uuid];
  elsif tg_table_name = 'execucao_financeira' then
    select array_agg(c.tdr_id) into v_tdrs from contratos c
     where c.id in ((n->>'contrato_id')::uuid, (o->>'contrato_id')::uuid) and c.tdr_id is not null;
  elsif tg_table_name = 'contrato_encerramentos' then
    select array_agg(x) into v_tdrs from (
      select (n->>'tdr_id')::uuid as x
      union select c.tdr_id from contratos c where c.id in ((n->>'contrato_id')::uuid, (o->>'contrato_id')::uuid)) q;
  elsif tg_table_name = 'contrato_coberturas' then
    select array_agg(x) into v_tdrs from (
      select (n->>'tdr_id')::uuid as x
      union select c.tdr_id from contratos c where c.id = (n->>'contrato_id')::uuid) q;
  end if;

  foreach t in array coalesce(v_tdrs, '{}') loop
    continue when t is null;
    begin
      perform fn_tdr_ajuste_cambial_avaliar(t);
    exception when others then
      raise warning 'Variação cambial do TDR % não avaliada: %', t, sqlerrm;
    end;
  end loop;
  return null;
end $$;
revoke execute on function public.fn_trg_ajuste_cambial() from public, anon, authenticated;

create constraint trigger trg_ajcambio_contratos
  after insert or update of status, tdr_id on public.contratos
  deferrable initially deferred for each row execute function public.fn_trg_ajuste_cambial();

create constraint trigger trg_ajcambio_ef
  after insert or update of situacao, valor_brl, valor_usd, valor_usd_unesco, contrato_id on public.execucao_financeira
  deferrable initially deferred for each row execute function public.fn_trg_ajuste_cambial();

create constraint trigger trg_ajcambio_encerramentos
  after insert or update of status on public.contrato_encerramentos
  deferrable initially deferred for each row execute function public.fn_trg_ajuste_cambial();

create constraint trigger trg_ajcambio_coberturas
  after insert on public.contrato_coberturas
  deferrable initially deferred for each row execute function public.fn_trg_ajuste_cambial();

create constraint trigger trg_ajcambio_tdrs
  after update of status, valor_usd, atividade_id on public.tdrs
  deferrable initially deferred for each row execute function public.fn_trg_ajuste_cambial();

-- ── Extrato: a variação lançada é uma linha de débito (negativa quando sobra) ─────────────────────
create or replace function public.fn_orcamento_extrato(p_atividade uuid)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare
  v_res jsonb; v_cred jsonb; v_deb jsonb; v_fontes jsonb; v_ev jsonb; v_rem jsonb;
  v_tot_cred numeric; v_tot_deb numeric;
begin
  if auth.uid() is not null and fn_perfil_atual() is null then
    raise exception 'Sem permissão.';
  end if;
  select to_jsonb(o) into v_res from public.vw_orcamento_atividade o where o.atividade_id = p_atividade;
  if v_res is null then raise exception 'Atividade não encontrada.'; end if;

  select coalesce(jsonb_agg(x order by x.criado_em, x.id), '[]'), coalesce(sum(x.valor_usd), 0)
    into v_cred, v_tot_cred
    from (select f.id, f.criado_em, f.tipo, f.valor_usd, f.descricao, f.orcamentaria,
                 f.ajusta_fonte_id, f.estorno_de,
                 r.numero  as remanejamento,
                 ct.numero as contrato,
                 td.numero as tdr,
                 ao.codigo as atividade_procedencia,
                 u.nome_completo as lancado_por
            from public.orcamento_fontes f
            left join public.remanejamentos r          on r.id  = f.remanejamento_id
            left join public.contrato_encerramentos ce on ce.id = f.encerramento_id
            left join public.contratos ct              on ct.id = ce.contrato_id
            left join public.tdrs td                   on td.id = ce.tdr_id
            left join public.orcamento_fontes fo       on fo.id = f.fonte_origem_id
            left join public.atividades ao             on ao.id = fo.atividade_id
            left join public.usuarios u                on u.id  = f.criado_por
           where f.atividade_id = p_atividade) x;

  select coalesce(jsonb_agg(d order by d.ordem, d.referencia), '[]'), coalesce(sum(d.valor_usd) filter (where d.conta), 0)
    into v_deb, v_tot_deb
    from (
      select 1 as ordem, 'tdr' as tipo, t.numero::text as referencia, t.status::text as situacao,
             coalesce(t.valor_usd, 0)::numeric(14,2) as valor_usd, true as conta,
             t.criado_em, null::text as detalhe
        from public.tdrs t
       where t.atividade_id = p_atividade and t.status <> 'cancelado' and not t.execucao_direta
      union all
      select 2, 'execucao_direta', 'Execução direta UNESCO', null,
             d.reserva_execucao_direta_usd + greatest(0, d.execucao_direta_realizada_usd - d.reserva_execucao_direta_usd),
             true, null,
             'reserva US$ ' || d.reserva_execucao_direta_usd || ' · realizado US$ ' || d.execucao_direta_realizada_usd
        from public.vw_orcamento_debitos d
       where d.atividade_id = p_atividade
         and (d.reserva_execucao_direta_usd <> 0 or d.execucao_direta_realizada_usd <> 0)
      union all
      select 3, 'excedente_contrato',
             coalesce(td.numero, ct.numero)::text, null,
             sum(cc.delta_usd)::numeric(14,2), true, min(cc.criado_em),
             'contratos acima do TDR: excedente R$ ' ||
               (select c2.excedente_depois_brl from public.contrato_coberturas c2
                 where c2.grupo = cc.grupo order by c2.seq desc limit 1)
        from public.contrato_coberturas cc
        left join public.tdrs td      on td.id = cc.tdr_id
        left join public.contratos ct on ct.id = cc.grupo
       where cc.atividade_id = p_atividade
       group by cc.grupo, td.numero, ct.numero
      having sum(cc.delta_usd) <> 0
      union all
      select 4, 'pagamento_contrato_sem_tdr', 'Pagamentos de contrato sem TDR', null,
             d.pagamentos_contrato_sem_tdr_usd, true, null, null
        from public.vw_orcamento_debitos d
       where d.atividade_id = p_atividade and d.pagamentos_contrato_sem_tdr_usd <> 0
      union all
      select 5, 'variacao_cambial', t.numero::text, null,
             (- aj.variacao_usd)::numeric(14,2), true, aj.criado_em,
             'reservado US$ ' || aj.compromisso_usd || ' · pago US$ ' || aj.pago_usd || ' (câmbio UNESCO) · liberado US$ '
               || aj.liberado_usd || case when aj.variacao_usd < 0 then ' · gasto a mais' else ' · sobra devolvida' end
        from public.tdr_ajustes_cambiais aj
        join public.tdrs t on t.id = aj.tdr_id
       where aj.atividade_id = p_atividade and aj.status = 'ativo'
    ) d;

  select coalesce(jsonb_agg(to_jsonb(fs) order by fs.ordem_consumo), '[]') into v_fontes
    from public.vw_orcamento_fontes_saldo fs where fs.atividade_id = p_atividade;

  select coalesce(jsonb_agg(to_jsonb(e) - 'atividade_id' order by e.criado_em), '[]') into v_ev
    from public.orcamento_eventos e where e.atividade_id = p_atividade;

  select coalesce(jsonb_agg(jsonb_build_object('numero', r.numero, 'status', r.status, 'valor_usd', i.valor_usd,
                                               'efetivado_em', r.efetivado_em, 'estorno_de', o.numero)
                            order by r.criado_em), '[]') into v_rem
    from public.remanejamento_itens i
    join public.remanejamentos r on r.id = i.remanejamento_id
    left join public.remanejamentos o on o.id = r.estorno_de
   where i.atividade_id = p_atividade and i.ativo and r.status not in ('rascunho');

  return jsonb_build_object(
    'gerado_em', now(),
    'resumo', v_res,
    'creditos', v_cred, 'total_creditos_usd', v_tot_cred,
    'debitos', v_deb, 'total_debitos_usd', v_tot_deb,
    'saldo_calculado_usd', v_tot_cred - v_tot_deb,
    'fecha', (v_tot_cred - v_tot_deb) = (v_res->>'saldo_usd')::numeric,
    'fontes', v_fontes, 'eventos_tdr', v_ev, 'remanejamentos', v_rem);
end $function$;

-- ── Auditor: o item da variação passa a apontar só o que ficou fora do saldo ─────────────────────
create or replace function public.fn_auditoria_orcamento()
 returns table(severidade text, titulo text, descricao text, recomendacao text, referencia_tabela text, referencia_id uuid, referencia_label text)
 language plpgsql stable security definer set search_path to 'public'
as $function$
declare v_ptax date;
begin
  return query
  select 'critico'::text,
         ('Orçamento: conferência do razão falhou (' || c.verificacao || ')')::text,
         ('Verificação "' || c.verificacao || '"' || coalesce(' na atividade ' || c.atividade_codigo, '')
           || ': esperado ' || coalesce(c.esperado::text, '—') || ', encontrado ' || coalesce(c.encontrado::text, '—')
           || coalesce(' (' || c.observacao || ')', '') || '.')::text,
         'Invariante do razão orçamentário violada: investigar antes de qualquer novo remanejamento. Ver fn_conferir_orcamento().'::text,
         'atividades'::text, a.id, ('Atividade ' || coalesce(c.atividade_codigo, 'global'))::text
    from public.fn_conferir_orcamento() c
    left join public.atividades a on a.codigo = c.atividade_codigo
   where not c.ok and c.verificacao not like 'info_%'
   limit 20;

  return query
  select 'critico'::text, ('Orçamento: remanejamento ' || v.numero || ' não fecha no razão')::text,
         ('Destinos US$ ' || v.destinos_usd || ', lançado a crédito US$ ' || v.recebido_usd
           || ', a débito US$ ' || v.cedido_usd || '.')::text,
         'Os três valores devem ser iguais. Conferir lançamentos do pedido em orcamento_fontes.'::text,
         'remanejamentos'::text, v.id, ('Remanejamento ' || v.numero)::text
    from public.vw_rem_conferencia v
   where v.destinos_usd <> v.recebido_usd or v.recebido_usd <> v.cedido_usd;

  return query
  select (case when now() - min(cc.criado_em) > interval '15 days' then 'alto' else 'medio' end)::text,
         ('Orçamento: contrato ' || c.numero || ' travado aguardando cobertura há '
           || extract(day from now() - min(cc.criado_em))::int || ' dia(s)')::text,
         ('O valor acima do TDR não coube no saldo livre da atividade ' || a.codigo || '. Falta cobrir US$ '
           || sum(cc.deficit_usd) || '. Sem produtos nem pagamentos até a cobertura.')::text,
         'Pedir cobertura em Remanejamento › Saldos (botão "Pedir cobertura"), reduzir o valor do contrato ou cancelá-lo.'::text,
         'contratos'::text, c.id, ('Contrato ' || c.numero)::text
    from public.contratos c
    join public.contrato_coberturas cc on cc.contrato_id = c.id and cc.situacao = 'aguardando'
    join public.atividades a on a.id = cc.atividade_id
   where c.status = 'aguardando_cobertura'
   group by c.id, c.numero, a.codigo;

  return query
  select (case when now() - h.ultimo > interval '20 days' then 'alto' else 'medio' end)::text,
         ('Orçamento: remanejamento ' || r.numero || ' parado na etapa ' || r.etapa_atual || ' há '
           || extract(day from now() - h.ultimo)::int || ' dia(s)')::text,
         ('O pedido está em aprovação e ninguém assinou, devolveu ou recusou desde '
           || to_char(h.ultimo at time zone 'America/Rio_Branco', 'DD/MM/YYYY') || '. Enquanto tramita, reserva o saldo das fontes de origem.')::text,
         'Cobrar o signatário da etapa atual (fila "Aguardando minha análise") ou cancelar o pedido se não for mais necessário.'::text,
         'remanejamentos'::text, r.id, ('Remanejamento ' || r.numero)::text
    from public.remanejamentos r
    cross join lateral (select max(x.criado_em) as ultimo from public.remanejamento_historico x
                         where x.remanejamento_id = r.id) h
   where r.status = 'em_aprovacao' and now() - h.ultimo > interval '7 days';

  return query
  select (case when exists (select 1 from public.remanejamentos where status in ('rascunho','em_aprovacao'))
               then 'alto' else 'medio' end)::text,
         ('Orçamento: cargo "' || g.nome || '" sem titular designado')::text,
         ('A cadeia de remanejamento é nominal e sem substituto: sem titular do cargo "' || g.nome
           || '", nenhum pedido passa dessa etapa.')::text,
         'Super admin designa o titular em Remanejamento › Signatários, com o ato de designação.'::text,
         'rem_cargos'::text, null::uuid, g.nome::text
    from public.rem_cargos g
   where fn_rem_titular(g.codigo) is null;

  select max(data) into v_ptax from public.cotacoes_ptax;
  if v_ptax is null or fn_hoje_acre() - v_ptax > 5 then
    return query select 'alto'::text,
      'Orçamento: cotação PTAX desatualizada'::text,
      ('Última PTAX gravada: ' || coalesce(to_char(v_ptax, 'DD/MM/YYYY'), 'nenhuma')
        || '. Com mais de 7 dias, cadastro de contrato acima do TDR passa a ser recusado (COTACAO_DESATUALIZADA).')::text,
      'Verificar o cron cotacao-ptax-diaria e a Edge Function cotacao-ptax (logs).'::text,
      'cotacoes_ptax'::text, null::uuid, 'PTAX'::text;
  end if;

  return query
  select 'medio'::text,
         ('Orçamento: ' || count(*) || ' e-mail(s) de remanejamento sem envio após 3 tentativas')::text,
         ('Último erro: ' || coalesce(max(n.ultimo_erro), '—'))::text,
         'Conferir as credenciais Gmail da Edge Function assinar-remanejamento; o sino segue avisando.'::text,
         'remanejamento_notificacoes'::text, null::uuid, 'Fila de e-mails'::text
    from public.remanejamento_notificacoes n
   where n.enviado_em is null and n.tentativas >= 3
  having count(*) > 0;

  return query
  select 'info'::text,
         ('Orçamento: atividade ' || o.codigo || ' com saldo livre negativo')::text,
         ('Débitos superam créditos em US$ ' || (o.reservado_usd - o.saldo_usd) || ' (inclui reservas de remanejamento). '
           || 'Novos TDRs são recusados e contratos acima do TDR ficam travados até cobertura.')::text,
         'Avaliar remanejamento de outra atividade ou redução de TDR.'::text,
         'atividades'::text, o.atividade_id, ('Atividade ' || o.codigo)::text
    from public.vw_orcamento_atividade o
   where o.saldo_usd - o.reservado_usd < 0;

  return query
  select 'baixo'::text, ('Orçamento: TDR ' || t.numero || ' sem valor em US$')::text,
         ('O TDR conta como zero no débito da atividade ' || a.codigo || ' e impede remanejar a partir dela.')::text,
         'Informar o valor em US$ do TDR.'::text,
         'tdrs'::text, t.id, ('TDR ' || t.numero)::text
    from public.tdrs t join public.atividades a on a.id = t.atividade_id
   where t.status <> 'cancelado' and t.valor_usd is null;

  return query
  select 'alto'::text,
         ('Orçamento: rescisão do contrato ' || r.numero || ' sem lançamento da indenização')::text,
         ('O distrato prevê indenização de R$ ' || r.indenizacao_brl || ' ao contratado, mas o lançamento no Financeiro '
           || case when r.indenizacao_lancamento_id is null then 'não existe' else 'foi cancelado' end || '.')::text,
         'Lançar (ou reativar) a indenização a pagar ligada ao contrato no Financeiro.'::text,
         'contratos'::text, r.contrato_id, ('Contrato ' || r.numero)::text
    from public.vw_contrato_rescisoes r
   where r.forma = 'distrato' and r.indenizacao_brl > 0
     and (r.indenizacao_lancamento_id is null or r.indenizacao_situacao = 'cancelado');

  return query
  select 'medio'::text,
         ('Orçamento: rescisão do contrato ' || r.numero || ' não fecha')::text,
         ('Valor do contrato R$ ' || r.valor_total_brl || ' ≠ pago R$ ' || r.pago_brl || ' + indenização R$ '
           || r.indenizacao_brl || ' + liberado à atividade R$ ' || r.liberado_brl || ' (diferença R$ ' || r.diferenca_brl || ').')::text,
         'Conferir produtos pagos, o lançamento da indenização e a liberação de saldo do contrato (vw_contrato_rescisoes).'::text,
         'contratos'::text, r.contrato_id, ('Contrato ' || r.numero)::text
    from public.vw_contrato_rescisoes r
   where abs(r.diferenca_brl) > 0.01;

  -- B1/B2: variação cambial de TDR fechado que NÃO está no saldo (sem ajuste lançado ou com ajuste de outro valor).
  -- Médio quando, somadas essas variações negativas da atividade, o saldo livre ficaria negativo.
  return query
  with v as (
    select x.*, sum(least(x.variacao_usd - coalesce(x.ajuste_usd, 0), 0)) over (partition by x.atividade_id) as neg_atividade
      from public.vw_tdr_variacao_cambial x
     where x.situacao = 'fechado' and abs(x.variacao_usd) >= 1
       and x.ajuste_usd is distinct from x.variacao_usd
  )
  select (case when s.saldo_livre_usd + v.neg_atividade < 0 then 'medio' else 'info' end)::text,
         ('Orçamento: variação cambial do TDR ' || v.tdr_numero || ' fora do saldo')::text,
         (coalesce('Lançado no saldo: US$ ' || v.ajuste_usd || '; valor de hoje: US$ ' || v.variacao_usd || '. ', '')
           || 'O TDR reservou US$ ' || v.compromisso_usd || '; foram pagos US$ ' || round(v.pago_usd, 2)
           || ' e liberados US$ ' || round(v.liberado_usd, 2) || '. '
           || case when v.variacao_usd < 0
                   then 'O projeto gastou US$ ' || abs(v.variacao_usd) || ' a mais do que o TDR reservou, e o saldo livre da atividade '
                        || v.atividade_codigo || ' ainda conta esse dinheiro como disponível.'
                   else 'Sobram US$ ' || v.variacao_usd || ' presos no TDR, que o saldo livre da atividade '
                        || v.atividade_codigo || ' ainda não mostra.' end
           || case when v.n_sem_cambio_unesco > 0
                   then ' ' || v.n_sem_cambio_unesco || ' pagamento(s) sem o câmbio da UNESCO: a conta é aproximada.' else '' end)::text,
         (case when v.n_sem_cambio_unesco > 0
               then 'Registrar no Financeiro o câmbio da UNESCO que falta: a variação entra sozinha no saldo quando o último for gravado.'
               else 'A regra automática não lançou este TDR. Conferir no relatório Or5; o super_admin pode rodar a regularização (fn_tdr_ajuste_cambial_regularizar).' end)::text,
         'tdrs'::text, v.tdr_id, ('TDR ' || v.tdr_numero)::text
    from v join public.vw_saldo_atividade s on s.id = v.atividade_id;

  -- Novo (B1): pagamento de contrato sem o câmbio da UNESCO (a variação do TDR fica aproximada e não pode ser lançada).
  return query
  select 'baixo'::text,
         ('Orçamento: pagamento sem câmbio da UNESCO no contrato ' || c.numero)::text,
         ('Pagamento de R$ ' || ef.valor_brl || coalesce(' em ' || to_char(ef.dt_pagamento, 'DD/MM/YYYY'), '')
           || ' sem o câmbio da UNESCO; o US$ usado é o estimado (US$ ' || coalesce(ef.valor_usd::text, '—') || ').')::text,
         'Registrar no Financeiro o câmbio da UNESCO desse pagamento (comprovante da UNESCO).'::text,
         'execucao_financeira'::text, ef.id, ('Contrato ' || c.numero)::text
    from public.execucao_financeira ef join public.contratos c on c.id = ef.contrato_id
   where ef.situacao = 'pago' and ef.valor_usd_unesco is null and ef.valor_brl <> 0;
end $function$;

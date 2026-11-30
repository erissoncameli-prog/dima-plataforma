-- =============================================================================
-- Atividades no resultado certo (pedido do dono, 29/11/2026)
--
-- O "Plano de orçamento detalhado" (anexo da proposta ao Fundo Brasil-ONU) tem
-- 3 resultados + o Componente de Gestão (= R4 no sistema). No cadastro, cada
-- atividade foi ligada ao resultado pelo 1º número do código, e a numeração do
-- cadastro ficou deslocada em relação à planilha:
--   planilha R2 (2.1.1–2.1.6, 2.2.4–2.2.6) → cadastrada como 1.5.x / 1.6.1–1.6.3 (R1)
--   planilha R3 (3.1.1–3.1.7)              → cadastrada como 2.1.1–2.1.7      (R2)
--   planilha Gestão (auditoria, gênero)    → cadastrada como 1.6.4 (R1) e 2.1.9 (R2)
-- Resultado: R3 e R4 sem nenhuma atividade nem orçamento.
--
-- Esta migração muda SÓ atividades.resultado_id. Códigos (usados nos números de
-- TDR, contratos e documentos), orçamento, razão, saldo, TDRs e contratos não mudam.
-- A troca fica no audit_log (trg_audit_atividades).
--
-- Também passa a manter resultados.orcamento_usd / ano1_usd / ano2_usd como
-- soma das atividades ativas do resultado (estavam parados na carga antiga e a
-- aba "Por resultado" do Financeiro lê orcamento_usd).
-- =============================================================================

do $$
declare
  v_n int;
  v_faltam text;
begin
  with mapa(codigo, res) as (values
    -- R1 — Práticas inovadoras para uma bioeconomia sustentável (planilha R1)
    ('1.1.1','R1'),('1.1.2','R1'),('1.1.3','R1'),('1.1.4','R1'),
    ('1.2.1','R1'),('1.3.1','R1'),('1.3.2','R1'),('1.4.1','R1'),
    -- R2 — Resiliência, segurança hídrica (planilha 2.1.1–2.1.6, 2.2.4–2.2.7)
    ('1.5.1','R2'),('1.5.2','R2'),('1.5.3','R2'),('1.5.4','R2'),('1.5.5','R2'),('1.5.6','R2'),
    ('1.6.1','R2'),('1.6.2','R2'),('1.6.3','R2'),('2.1.8','R2'),
    -- R3 — Governança e capacitação com equidade de gênero (planilha 3.1.1–3.1.7)
    ('2.1.1','R3'),('2.1.2','R3'),('2.1.3','R3'),('2.1.4','R3'),('2.1.5','R3'),('2.1.6','R3'),('2.1.7','R3'),
    -- R4 — Gestão do projeto (planilha: auditoria independente e especialista em gênero)
    ('1.6.4','R4'),('2.1.9','R4')
  )
  select string_agg(a.codigo, ', ' order by a.codigo) into v_faltam
    from public.atividades a
   where coalesce(a.ativo, true)
     and not exists (select 1 from mapa m where m.codigo = a.codigo);
  if v_faltam is not null then
    raise exception 'Atividade ativa sem resultado definido no mapa: %', v_faltam;
  end if;

  with mapa(codigo, res) as (values
    ('1.1.1','R1'),('1.1.2','R1'),('1.1.3','R1'),('1.1.4','R1'),
    ('1.2.1','R1'),('1.3.1','R1'),('1.3.2','R1'),('1.4.1','R1'),
    ('1.5.1','R2'),('1.5.2','R2'),('1.5.3','R2'),('1.5.4','R2'),('1.5.5','R2'),('1.5.6','R2'),
    ('1.6.1','R2'),('1.6.2','R2'),('1.6.3','R2'),('2.1.8','R2'),
    ('2.1.1','R3'),('2.1.2','R3'),('2.1.3','R3'),('2.1.4','R3'),('2.1.5','R3'),('2.1.6','R3'),('2.1.7','R3'),
    ('1.6.4','R4'),('2.1.9','R4')
  )
  update public.atividades a
     set resultado_id = r.id
    from mapa m
    join public.resultados r on r.codigo = m.res
   where a.codigo = m.codigo
     and a.resultado_id is distinct from r.id;
  get diagnostics v_n = row_count;
  raise notice 'Atividades com resultado trocado: %', v_n;
end $$;

-- ---------------------------------------------------------------------------
-- resultados.orcamento_usd/ano1_usd/ano2_usd = soma das atividades ativas
-- ---------------------------------------------------------------------------
create or replace function public.fn_resultado_recalcular(p_resultado uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.resultados r
     set orcamento_usd = s.orc, ano1_usd = s.a1, ano2_usd = s.a2
    from (select coalesce(sum(a.orcamento_usd), 0)::numeric(14,2) orc,
                 coalesce(sum(a.ano1_usd), 0)::numeric(14,2)      a1,
                 coalesce(sum(a.ano2_usd), 0)::numeric(14,2)      a2
            from public.atividades a
           where a.resultado_id = p_resultado and coalesce(a.ativo, true)) s
   where r.id = p_resultado
     and (r.orcamento_usd, r.ano1_usd, r.ano2_usd) is distinct from (s.orc, s.a1, s.a2);
$$;
revoke execute on function public.fn_resultado_recalcular(uuid) from public, anon, authenticated;

create or replace function public.fn_trg_atividade_resultado_soma()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- atividade não se apaga (desativar = ativo=false), então só INSERT e UPDATE
  if tg_op = 'UPDATE' and old.resultado_id is not null then
    perform public.fn_resultado_recalcular(old.resultado_id);
  end if;
  if new.resultado_id is not null
     and (tg_op = 'INSERT' or new.resultado_id is distinct from old.resultado_id) then
    perform public.fn_resultado_recalcular(new.resultado_id);
  end if;
  return null;
end $$;
revoke execute on function public.fn_trg_atividade_resultado_soma() from public, anon, authenticated;

create or replace trigger trg_atividade_resultado_soma
  after insert or update of resultado_id, orcamento_usd, ano1_usd, ano2_usd, ativo
  on public.atividades
  for each row execute function public.fn_trg_atividade_resultado_soma();

select public.fn_resultado_recalcular(id) from public.resultados;

comment on column public.resultados.orcamento_usd is
  'Cache: soma de atividades.orcamento_usd das atividades ativas do resultado (trg_atividade_resultado_soma). Não editar à mão.';
comment on column public.atividades.resultado_id is
  'Resultado do Plano de orçamento detalhado. NÃO segue o 1º número do código: 1.5.x/1.6.1–1.6.3/2.1.8 = R2, 2.1.1–2.1.7 = R3, 1.6.4 e 2.1.9 = R4 (migração 20261207).';

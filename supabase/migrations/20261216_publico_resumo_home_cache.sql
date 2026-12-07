-- Site público: resumo da página inicial guardado por 10 minutos (desempenho, 07/12/2026)
--
-- fn_publico_resumo_home junta 6 funções públicas (operacional, financeiro, resultados 2x, galeria,
-- linha do tempo). Medido em produção: ~100 ms com a conexão já usada e 600 ms ou mais na primeira
-- vez de cada conexão (média de 716 ms em 1.600 chamadas). O resultado é o mesmo para todos os
-- visitantes e muda pouco: a função passa a devolver o último cálculo se tiver menos de 10 minutos.
--
-- O cálculo é o de antes, sem mudança (fn_publico_resumo_home_calc). A tabela de cache não tem
-- policy nem grant: só as duas funções (dono postgres) leem e gravam. Grava no máximo 6 vezes por
-- hora, e só se alguém abrir o site.

create table if not exists public.publico_cache (
  chave      text primary key,
  dados      jsonb not null,
  gerado_em  timestamptz not null default now()
);
alter table public.publico_cache enable row level security;
revoke all on public.publico_cache from public, anon, authenticated;

-- O cálculo de antes, intacto
create or replace function public.fn_publico_resumo_home_calc()
returns jsonb
language sql
stable security definer
set search_path to 'public'
as $function$
  with op  as (select public.fn_publico_operacional() as d),
       fin as (select public.fn_publico_financeiro_agregado() as d),
       mz  as (select avg(least(coalesce(r.pct_confirmado, 0), 100)) as media,
                      count(*) filter (where coalesce(r.pct_confirmado, 0) > 0) as com_avanco,
                      count(*) as total
               from public.fn_publico_resultados() r),
       mzm as (select avg(least(coalesce(r.pct_confirmado, 0), 100)) as media
               from public.fn_publico_resultados() r where coalesce(r.meta_numerica, 0) > 0)
  select jsonb_build_object(
    'atividades_ativas',     op.d->'atividades_ativas',
    'tdrs_aprovados',        op.d->'tdrs_aprovados',
    'tdrs_total',            op.d->'tdrs_total',
    'produtos_entregues',    op.d->'produtos_entregues',
    'pontos_mapa',           op.d->'pontos_mapa',
    'pct_executado',         fin.d->'total'->'pct_executado',
    'metas_progresso_medio', round(coalesce(mzm.media, 0), 1),
    'indicadores_com_avanco', mz.com_avanco,
    'indicadores_total',     mz.total,
    'produtos_publicados',   jsonb_array_length(public.fn_publico_galeria_produtos()),
    'marcos_publicados',     jsonb_array_length(public.fn_publico_linha_tempo()->'eventos'),
    'atualizado_em',         fin.d->'atualizado_em'
  )
  from op, fin, mz, mzm
$function$;
revoke execute on function public.fn_publico_resumo_home_calc() from public, anon, authenticated;

-- A função que o site chama: mesmo nome, mesmo retorno
create or replace function public.fn_publico_resumo_home()
returns jsonb
language plpgsql
volatile security definer
set search_path to 'public'
as $function$
declare
  v jsonb;
begin
  select c.dados into v
    from public.publico_cache c
   where c.chave = 'resumo_home' and c.gerado_em > now() - interval '10 minutes';
  if v is not null then
    return v;
  end if;

  v := public.fn_publico_resumo_home_calc();
  -- guardar é só ganho: chamada só de leitura (GET) ou qualquer falha ao gravar não impede a resposta
  begin
    insert into public.publico_cache (chave, dados, gerado_em)
    values ('resumo_home', v, now())
    on conflict (chave) do update set dados = excluded.dados, gerado_em = excluded.gerado_em;
  exception when others then
    null;
  end;
  return v;
end;
$function$;
revoke execute on function public.fn_publico_resumo_home() from public;
grant execute on function public.fn_publico_resumo_home() to anon, authenticated, service_role;

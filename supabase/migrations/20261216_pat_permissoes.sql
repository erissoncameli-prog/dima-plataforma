-- Patrimônio: as 4 permissões da tela numa chamada só (desempenho, 07/12/2026)
-- A tela fazia 4 pedidos (fn_pat_pode_ver, _gerir, _coordenar, _ver_valor) antes de carregar os dados.
-- Mesmas funções, mesma resposta — só juntas. Sem login, todas falsas.
create or replace function public.fn_pat_permissoes()
returns jsonb
language sql
stable security definer
set search_path to 'public'
as $function$
  select jsonb_build_object(
    'ver',       coalesce(public.fn_pat_pode_ver(), false),
    'gerir',     coalesce(public.fn_pat_pode_gerir(), false),
    'coordenar', coalesce(public.fn_pat_pode_coordenar(), false),
    'valor',     coalesce(public.fn_pat_pode_ver_valor(), false)
  )
$function$;
revoke execute on function public.fn_pat_permissoes() from public, anon;
grant execute on function public.fn_pat_permissoes() to authenticated, service_role;

-- Stub da regra de acesso por módulo (migração 20261127_acessos_d) que a fase 8 usa
-- (fn_pat_pode_gerir_u). NÃO aplicar em produção: lá a função já existe.
create or replace function public.fn_usuario_modulo(p_uid uuid, p_modulo text)
returns boolean language sql stable security definer set search_path to 'public' as $f$
  select exists (
    select 1 from public.usuarios u
     where u.id = p_uid and u.ativo
       and (u.perfil = 'super_admin'
            or exists (select 1 from public.usuario_permissoes p
                        where p.usuario_id = u.id and p.modulo = p_modulo and p.ativo
                          and p.valido_de <= now() and (p.valido_ate is null or p.valido_ate > now()))));
$f$;
revoke execute on function public.fn_usuario_modulo(uuid, text) from public, anon, authenticated;

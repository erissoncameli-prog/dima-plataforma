-- Corrigir o e-mail de um usuário pela tela de Usuários (pedido do dono, 16/12/2026; caso: e-mail errado da Silvia).
-- O e-mail mora em dois lugares e os dois mudam juntos, numa transação:
--   auth.users.email (+ auth.identities do provedor e-mail) = login;  public.usuarios.email = telas e avisos.
-- Só super_admin ATIVO. A troca entra no audit_log pelo fn_trg_audit de usuarios (antes/depois).
-- A senha não muda; as sessões abertas continuam valendo.

create or replace function public.fn_usuario_alterar_email(p_usuario uuid, p_email text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'auth', 'extensions'
as $function$
declare
  v_novo   text := lower(btrim(coalesce(p_email, '')));
  v_antigo text;
begin
  if not exists (
    select 1 from public.usuarios
     where id = auth.uid() and ativo and perfil = 'super_admin'
  ) then
    raise exception 'EMAIL_SO_SUPER_ADMIN: só o super_admin muda o e-mail de um usuário' using errcode = '42501';
  end if;

  if v_novo !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' or length(v_novo) > 254 then
    raise exception 'EMAIL_INVALIDO: e-mail inválido' using errcode = '22023';
  end if;

  select email into v_antigo from public.usuarios where id = p_usuario for update;
  if not found then
    raise exception 'USUARIO_NAO_ENCONTRADO: usuário não encontrado' using errcode = 'P0002';
  end if;
  if not exists (select 1 from auth.users where id = p_usuario) then
    raise exception 'USUARIO_NAO_ENCONTRADO: usuário sem conta de login' using errcode = 'P0002';
  end if;

  if lower(coalesce(v_antigo, '')) = v_novo
     and exists (select 1 from auth.users where id = p_usuario and lower(coalesce(email, '')) = v_novo) then
    return jsonb_build_object('alterado', false, 'email', v_novo);
  end if;

  if exists (select 1 from auth.users where lower(email) = v_novo and id <> p_usuario)
     or exists (select 1 from public.usuarios where lower(email) = v_novo and id <> p_usuario) then
    raise exception 'EMAIL_EM_USO: este e-mail já pertence a outra conta' using errcode = '23505';
  end if;

  update auth.users
     set email = v_novo,
         email_confirmed_at = coalesce(email_confirmed_at, now()),
         updated_at = now()
   where id = p_usuario;

  update auth.identities
     set identity_data = jsonb_set(coalesce(identity_data, '{}'::jsonb), '{email}', to_jsonb(v_novo)),
         updated_at = now()
   where user_id = p_usuario and provider = 'email';

  update public.usuarios
     set email = v_novo, atualizado_em = now()
   where id = p_usuario;

  return jsonb_build_object('alterado', true, 'email', v_novo, 'anterior', v_antigo);
end;
$function$;

revoke execute on function public.fn_usuario_alterar_email(uuid, text) from public, anon;
grant  execute on function public.fn_usuario_alterar_email(uuid, text) to authenticated;

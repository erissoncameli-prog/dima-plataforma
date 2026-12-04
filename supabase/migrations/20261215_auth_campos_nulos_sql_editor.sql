-- Login com "Database error querying schema" (código 500) — colar no SQL Editor do Supabase.
--
-- Causa: conta criada por INSERT direto em auth.users ficou com campos de texto do Auth em NULL.
-- O servidor de login lê esses campos como texto e falha só para essa conta (caso: Mikaela, 04/12/2026).
-- A correção troca NULL por '' (o valor que o próprio Auth grava). Não mexe em senha, e-mail, perfil
-- nem acessos. Pode rodar mais de uma vez.

-- 1) Conferir: quais contas têm campo nulo (e se têm a identidade de e-mail)
select u.email,
       u.confirmation_token is null        as confirmation_token_nulo,
       u.recovery_token is null            as recovery_token_nulo,
       u.email_change is null              as email_change_nulo,
       u.email_change_token_new is null    as email_change_token_new_nulo,
       u.email_change_token_current is null as email_change_token_current_nulo,
       u.phone_change is null              as phone_change_nulo,
       u.phone_change_token is null        as phone_change_token_nulo,
       u.reauthentication_token is null    as reauthentication_token_nulo,
       (select count(*) from auth.identities i where i.user_id = u.id) as identidades
  from auth.users u
 where u.confirmation_token is null or u.recovery_token is null or u.email_change is null
    or u.email_change_token_new is null or u.email_change_token_current is null
    or u.phone_change is null or u.phone_change_token is null or u.reauthentication_token is null;

-- 2) Corrigir todas as contas nessa situação
update auth.users set
  confirmation_token         = coalesce(confirmation_token, ''),
  recovery_token             = coalesce(recovery_token, ''),
  email_change               = coalesce(email_change, ''),
  email_change_token_new     = coalesce(email_change_token_new, ''),
  email_change_token_current = coalesce(email_change_token_current, ''),
  phone_change               = coalesce(phone_change, ''),
  phone_change_token         = coalesce(phone_change_token, ''),
  reauthentication_token     = coalesce(reauthentication_token, '')
 where confirmation_token is null or recovery_token is null or email_change is null
    or email_change_token_new is null or email_change_token_current is null
    or phone_change is null or phone_change_token is null or reauthentication_token is null;

-- 3) Rodar a consulta 1 de novo: deve voltar vazia.

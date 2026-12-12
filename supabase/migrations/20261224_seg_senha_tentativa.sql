-- ════════════════════════════════════════════════════════════════════════
-- Senha conferida no banco, com o bloqueio por tentativas numa só transação
-- (12/12/2026, pedido do dono: limite de tentativas contra milhares de senhas).
--
-- Antes: cada Edge Function que reconfirma a senha (assinar-remanejamento, tdr-fase,
-- patrimonio-termo, mapa-confirmar, conferir-nota-tecnica, conta-acesso) fazia
--   1) fn_rem_senha_bloqueada_ate  2) login no Auth (grant_type=password)  3) fn_rem_registrar_tentativa
-- em três passos separados. Problemas:
--   • tentativas ao mesmo tempo passavam todas do limite (conferia antes, gravava depois —
--     achado da auditoria de segurança de 08/12);
--   • o login no Auth sai do IP do servidor (todos dividiam o limite por IP do Supabase) e
--     deixaria de funcionar no dia em que o captcha do Supabase for ligado (o login por senha
--     passa a exigir o desafio resolvido no navegador).
--
-- Agora: fn_senha_tentativa(usuario, senha, origem) faz tudo sob uma trava por pessoa
-- (pg_advisory_xact_lock): confere o bloqueio, compara a senha com o hash bcrypt de auth.users
-- (hash do Auth comparado pelo pgcrypto em $2a$) e grava a tentativa. Só service_role executa.
-- A regra do bloqueio não mudou: 5 erros em 30 min ⇒ 30 min sem conferir (fn_rem_senha_bloqueada_ate).
--
-- Só create or replace / add column if not exists: cabe no apply_migration.
-- ════════════════════════════════════════════════════════════════════════

-- De onde veio a tentativa (assinatura, pagamento, mapa…): só para o Auditor/consulta.
alter table public.rem_tentativas_senha add column if not exists origem text;

create or replace function public.fn_senha_tentativa(p_usuario_id uuid, p_senha text, p_origem text default null)
returns jsonb language plpgsql security definer set search_path to 'public', 'extensions' as $f$
declare
  v_bloq   timestamptz;
  v_hash   text;
  v_banido timestamptz;
  v_ok     boolean;
  v_origem text := nullif(left(btrim(coalesce(p_origem, '')), 40), '');
begin
  if p_usuario_id is null then
    return jsonb_build_object('ok', false);
  end if;

  -- uma conferência por pessoa de cada vez: a 6ª tentativa simultânea espera a 5ª gravar
  perform pg_advisory_xact_lock(hashtextextended('dima_senha:' || p_usuario_id::text, 0));

  v_bloq := public.fn_rem_senha_bloqueada_ate(p_usuario_id);
  if v_bloq is not null then
    return jsonb_build_object('ok', false, 'bloqueado_ate', v_bloq);
  end if;

  select encrypted_password, banned_until into v_hash, v_banido
    from auth.users where id = p_usuario_id;

  if not found then
    return jsonb_build_object('ok', false);
  end if;
  -- conta banida (desativada/suspensa) não confirma nada, como o login do Auth
  if v_banido is not null and v_banido > now() then
    return jsonb_build_object('ok', false, 'banido', true);
  end if;
  -- hash que não é bcrypt: a Edge Function cai no caminho antigo (login no Auth); nada é gravado
  if v_hash is null or v_hash !~ '^\$2[aby]\$' then
    return jsonb_build_object('ok', null, 'formato', 'desconhecido');
  end if;

  -- o pgcrypto só calcula bcrypt com o prefixo $2a$ (com $2b$/$2y$ ele cai em outro algoritmo);
  -- para senhas comuns os três prefixos dão o mesmo hash, então tudo é comparado em $2a$
  v_hash := regexp_replace(v_hash, '^\$2[by]\$', '$2a$');
  v_ok := v_hash = extensions.crypt(coalesce(p_senha, ''), v_hash);

  insert into public.rem_tentativas_senha (usuario_id, sucesso, origem) values (p_usuario_id, v_ok, v_origem);

  return jsonb_build_object('ok', v_ok,
    -- se este erro foi o 5º, a pessoa já fica sabendo até quando espera
    'bloqueado_ate', case when v_ok then null else public.fn_rem_senha_bloqueada_ate(p_usuario_id) end);
end $f$;
revoke execute on function public.fn_senha_tentativa(uuid, text, text) from public, anon, authenticated;
grant execute on function public.fn_senha_tentativa(uuid, text, text) to service_role;

-- O registro antigo de tentativa (ainda usado no caminho de reserva das Edge Functions) também passa
-- a esperar a trava da pessoa, para não furar a contagem quando os dois caminhos rodam juntos.
create or replace function public.fn_rem_registrar_tentativa(p_usuario_id uuid, p_sucesso boolean)
returns void language plpgsql security definer set search_path to 'public' as $f$
begin
  perform pg_advisory_xact_lock(hashtextextended('dima_senha:' || p_usuario_id::text, 0));
  insert into public.rem_tentativas_senha (usuario_id, sucesso) values (p_usuario_id, p_sucesso);
end $f$;
revoke execute on function public.fn_rem_registrar_tentativa(uuid, boolean) from public, anon, authenticated;
grant execute on function public.fn_rem_registrar_tentativa(uuid, boolean) to service_role;

comment on function public.fn_senha_tentativa(uuid, text, text) is
  'Confere a senha de login da pessoa (hash bcrypt de auth.users) com o bloqueio de 5 erros/30 min, sob trava por pessoa, e grava a tentativa. Só service_role (Edge Functions que reconfirmam a senha).';

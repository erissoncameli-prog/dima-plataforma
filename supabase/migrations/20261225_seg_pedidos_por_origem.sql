-- ════════════════════════════════════════════════════════════════════════
-- Pedido de nova senha / de voltar a entrar: limite por ORIGEM no lugar do teto geral
-- (achado C21 da auditoria de segurança de 08/12/2026; 12/12/2026).
--
-- Antes: fn_senha_pedir e fn_retorno_pedir paravam de emitir link quando havia 100 linhas em
-- acesso_links na última hora. Quem soubesse ~34 e-mails reais esgotava o teto (3 por conta/hora)
-- e ninguém recuperava a senha por 1 hora — em silêncio.
--
-- Agora:
--   • a Edge Function conta-acesso chama fn_acesso_origem_registrar ANTES de fn_senha_pedir/fn_retorno_pedir,
--     com o resumo HMAC-SHA-256 do IP (nunca o IP; IPv6 conta o /64 — _shared/origem.ts). Acima de
--     acesso_regras.pedidos_origem_hora (10) pedidos aceitos por origem na última hora, recusa — e a tela
--     recebe a MESMA resposta de sempre, sem e-mail;
--   • o limite de 3 por conta/hora continua em fn_senha_pedir/fn_retorno_pedir;
--   • o teto geral virou DISJUNTOR bem acima do uso real (acesso_regras.disjuntor_hora = 300/hora, nos
--     pedidos aceitos e nos links emitidos). Ao disparar, avisa os super_admins no sino (uma vez por hora)
--     e fica em acesso_disjuntor_acionamentos para o Auditor (fn_auditoria_acessos), em vez de silenciar.
--
-- Origem: o IP vem do cabeçalho cf-connecting-ip (gravado pela Cloudflare na frente do Supabase; o cliente
-- não forja). O x-forwarded-for é forjável no Supabase (o valor mandado pelo cliente fica em 1º e o IP real é
-- acrescentado no fim) e só é usado se o cf-connecting-ip faltar: a linha fica com fonte='xff' e o Auditor avisa.
-- Sem nenhum dos dois (fonte='nenhuma'), só o disjuntor conta.
--
-- Retenção (ROPA TRAT-007): o resumo da origem é apagado (vira NULL) 24 horas depois — por fn_acesso_origem_retencao
-- (cron acesso-origem-retencao, de hora em hora, e a cada pedido). A linha sem resumo (só data, ação e se foi recusado)
-- fica até 30 dias e então é REAPROVEITADA pelo próximo pedido: a tabela não cresce sem fim e nada é apagado.
--
-- Só create table / add column if not exists / create or replace: cabe no apply_migration.
-- O ROPA vai em 20261225_seg_pedidos_por_origem_ropa_sql_editor.sql (UPDATE em lgpd_tratamentos).
-- ════════════════════════════════════════════════════════════════════════

-- ── 1. Regras ─────────────────────────────────────────────────────────
alter table public.acesso_regras
  add column if not exists pedidos_origem_hora int not null default 10 check (pedidos_origem_hora between 3 and 1000),
  add column if not exists disjuntor_hora      int not null default 300 check (disjuntor_hora between 50 and 100000);
comment on column public.acesso_regras.pedidos_origem_hora is
  'Pedidos sem login (nova senha / voltar a entrar) aceitos por origem (IP ou /64) por hora. Acima disso, a Edge Function conta-acesso responde igual e não envia nada.';
comment on column public.acesso_regras.disjuntor_hora is
  'Disjuntor geral: pedidos aceitos (e links emitidos) por hora em toda a plataforma. Bem acima do uso real; ao disparar avisa o super_admin e o Auditor.';

-- ── 2. Pedidos por origem (sem policy nem grant) ──────────────────────
create table if not exists public.acesso_pedidos_origem (
  id          bigserial primary key,
  origem_hash text check (origem_hash ~ '^[0-9a-f]{64}$'),          -- HMAC do IP; NULL depois de 24 h
  fonte       text not null check (fonte in ('cf','xff','nenhuma')), -- de onde veio o IP
  acao        text not null check (acao in ('senha','retorno')),
  recusado    boolean not null default false,                        -- 1ª recusa da origem na hora (para o Auditor)
  criado_em   timestamptz not null default now()
);
create index if not exists acesso_pedidos_origem_h   on public.acesso_pedidos_origem (origem_hash, criado_em desc) where origem_hash is not null;
create index if not exists acesso_pedidos_origem_ret on public.acesso_pedidos_origem (criado_em) where origem_hash is not null;
create index if not exists acesso_pedidos_origem_t   on public.acesso_pedidos_origem (criado_em);
alter table public.acesso_pedidos_origem enable row level security;
revoke all on public.acesso_pedidos_origem from public, anon, authenticated;
revoke all on sequence public.acesso_pedidos_origem_id_seq from public, anon, authenticated;
comment on table public.acesso_pedidos_origem is
  'Pedidos sem login de nova senha / voltar a entrar, por origem (resumo HMAC do IP, nunca o IP; apagado em 24 h). Escrita só por fn_acesso_origem_registrar (service_role). ROPA TRAT-007.';

-- ── 3. Disjuntor: cada acionamento (no máximo um por hora) ─────────────
create table if not exists public.acesso_disjuntor_acionamentos (
  id        bigserial primary key,
  motivo    text not null check (motivo in ('pedidos','links')),
  contagem  int not null,
  limite    int not null,
  criado_em timestamptz not null default now()
);
create index if not exists acesso_disjuntor_acionamentos_t on public.acesso_disjuntor_acionamentos (criado_em desc);
alter table public.acesso_disjuntor_acionamentos enable row level security;
revoke all on public.acesso_disjuntor_acionamentos from public, anon, authenticated;
revoke all on sequence public.acesso_disjuntor_acionamentos_id_seq from public, anon, authenticated;

create or replace function public.fn_acesso_disjuntor_acionar(p_motivo text, p_contagem int, p_limite int)
returns void language plpgsql security definer set search_path to 'public' as $f$
begin
  -- um registro e um aviso por hora, mesmo com muitos pedidos ao mesmo tempo
  perform pg_advisory_xact_lock(hashtextextended('dima_acesso_disjuntor', 0));
  if exists (select 1 from public.acesso_disjuntor_acionamentos where criado_em > now() - interval '1 hour') then
    return;
  end if;
  insert into public.acesso_disjuntor_acionamentos (motivo, contagem, limite) values (p_motivo, p_contagem, p_limite);
  perform public.fn_acesso_avisar_admins('acesso_bloqueio',
    'Recuperação de senha: disjuntor ligado',
    'Na última hora, ' || case when p_motivo = 'links' then p_contagem || ' links de acesso foram emitidos'
                               else p_contagem || ' pedidos de nova senha foram aceitos' end
      || ' (limite ' || p_limite || '). Até a contagem baixar, ninguém recebe o link de nova senha. '
      || 'Pode ser ataque vindo de muitos endereços; o limite por origem continua valendo. Veja a Auditoria.',
    'auditoria.html');
end $f$;
revoke execute on function public.fn_acesso_disjuntor_acionar(text, int, int) from public, anon, authenticated;

-- ── 4. Retenção: o resumo da origem some em 24 horas ──────────────────
create or replace function public.fn_acesso_origem_retencao()
returns int language plpgsql security definer set search_path to 'public' as $f$
declare n int;
begin
  update public.acesso_pedidos_origem set origem_hash = null
   where origem_hash is not null and criado_em < now() - interval '24 hours';
  get diagnostics n = row_count;
  return n;
end $f$;
revoke execute on function public.fn_acesso_origem_retencao() from public, anon, authenticated;
grant execute on function public.fn_acesso_origem_retencao() to service_role;

-- Grava um pedido reaproveitando uma linha com mais de 30 dias (nada é apagado; a tabela não cresce sem fim)
create or replace function public.fn_acesso_origem_gravar(p_hash text, p_fonte text, p_acao text, p_recusado boolean)
returns void language plpgsql security definer set search_path to 'public' as $f$
begin
  update public.acesso_pedidos_origem
     set origem_hash = p_hash, fonte = p_fonte, acao = p_acao, recusado = p_recusado, criado_em = now()
   where id = (select id from public.acesso_pedidos_origem
                where criado_em < now() - interval '30 days'
                order by criado_em limit 1 for update skip locked);
  if not found then
    insert into public.acesso_pedidos_origem (origem_hash, fonte, acao, recusado) values (p_hash, p_fonte, p_acao, p_recusado);
  end if;
end $f$;
revoke execute on function public.fn_acesso_origem_gravar(text, text, text, boolean) from public, anon, authenticated;

-- ── 5. O registro do pedido (Edge Function conta-acesso, antes de fn_senha_pedir/fn_retorno_pedir) ─
-- Devolve {ok: true} para seguir; {ok: false, motivo: 'origem'|'disjuntor'} para responder igual e não enviar nada.
create or replace function public.fn_acesso_origem_registrar(p_origem_hash text, p_fonte text, p_acao text)
returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare
  v_hash  text := case when coalesce(p_origem_hash, '') ~ '^[0-9a-f]{64}$' then p_origem_hash end;
  v_fonte text;
  v_acao  text := case when p_acao = 'retorno' then 'retorno' else 'senha' end;
  v_lim   int;
  v_disj  int;
  v_n     int;
  v_aceitos   int;
  v_recusados int;
begin
  v_fonte := case when v_hash is null then 'nenhuma' when p_fonte = 'cf' then 'cf' else 'xff' end;
  select coalesce(pedidos_origem_hora, 10), coalesce(disjuntor_hora, 300) into v_lim, v_disj from public.acesso_regras;
  v_lim := coalesce(v_lim, 10); v_disj := coalesce(v_disj, 300);

  -- uma conferência por origem de cada vez: o 11º pedido simultâneo espera o 10º gravar
  perform pg_advisory_xact_lock(hashtextextended('dima_acesso_origem:' || coalesce(v_hash, '-'), 0));

  perform public.fn_acesso_origem_retencao();

  -- disjuntor geral: muitos pedidos aceitos na última hora (de muitas origens)
  select count(*) into v_n from public.acesso_pedidos_origem where not recusado and criado_em > now() - interval '1 hour';
  if v_n >= v_disj then
    perform public.fn_acesso_disjuntor_acionar('pedidos', v_n, v_disj);
    return jsonb_build_object('ok', false, 'motivo', 'disjuntor');
  end if;

  -- limite por origem (sem origem conhecida, só o disjuntor)
  if v_hash is not null then
    select count(*) filter (where not recusado), count(*) filter (where recusado)
      into v_aceitos, v_recusados
      from public.acesso_pedidos_origem where origem_hash = v_hash and criado_em > now() - interval '1 hour';
    if v_aceitos >= v_lim then
      -- só a 1ª recusa da hora é gravada: a origem insistente não enche a tabela
      if v_recusados = 0 then perform public.fn_acesso_origem_gravar(v_hash, v_fonte, v_acao, true); end if;
      return jsonb_build_object('ok', false, 'motivo', 'origem');
    end if;
  end if;

  perform public.fn_acesso_origem_gravar(v_hash, v_fonte, v_acao, false);
  return jsonb_build_object('ok', true);
end $f$;
revoke execute on function public.fn_acesso_origem_registrar(text, text, text) from public, anon, authenticated;
grant execute on function public.fn_acesso_origem_registrar(text, text, text) to service_role;
comment on function public.fn_acesso_origem_registrar(text, text, text) is
  'Limite por origem dos pedidos sem login (C21): registra o resumo HMAC do IP e diz se o pedido segue. Só service_role (Edge Function conta-acesso).';

-- ── 6. Teto geral antigo (100 linhas/hora, em silêncio) → disjuntor que avisa ─
create or replace function public.fn_senha_pedir(p_email text, p_token_hash text)
returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare v_email text := lower(trim(coalesce(p_email, ''))); v_u record; v_n int; v_disj int;
begin
  if length(v_email) not between 3 and 254 or v_email not like '%_@_%' or coalesce(p_token_hash, '') !~ '^[0-9a-f]{64}$' then
    return '{}'::jsonb;
  end if;
  v_disj := coalesce((select disjuntor_hora from public.acesso_regras), 300);
  select count(*) into v_n from public.acesso_links where criado_em > now() - interval '1 hour';
  if v_n >= v_disj then
    perform public.fn_acesso_disjuntor_acionar('links', v_n, v_disj);
    return '{}'::jsonb;
  end if;
  select id, nome_completo, email, ativo, bloqueado_inatividade_em, coalesce(idioma_pref::text, 'pt') idioma
    into v_u from public.usuarios where lower(email) = v_email limit 1;
  if v_u.id is null then return '{}'::jsonb; end if;
  if (select count(*) from public.acesso_links where usuario_id = v_u.id and criado_em > now() - interval '1 hour') >= 3 then
    return '{}'::jsonb;
  end if;
  if not v_u.ativo then
    insert into public.acesso_links (usuario_id, finalidade, dados) values (v_u.id, 'negado', '{"pedido":"senha"}');
    return '{}'::jsonb;
  end if;
  if v_u.bloqueado_inatividade_em is not null then
    if exists (select 1 from public.usuario_pedidos_acesso where usuario_id = v_u.id and tipo = 'liberacao' and status = 'pendente') then
      return '{}'::jsonb;
    end if;
    insert into public.acesso_links (usuario_id, finalidade, token_hash, dados, expira_em)
    values (v_u.id, 'retorno', p_token_hash, jsonb_build_object('situacao', 'suspensa', 'origem', 'senha'), now() + interval '24 hours');
    return jsonb_build_object('enviar', 'retorno', 'situacao', 'suspensa', 'email', v_u.email, 'nome', v_u.nome_completo, 'idioma', v_u.idioma);
  end if;
  update public.acesso_links set cancelado_em = now()
   where usuario_id = v_u.id and finalidade = 'senha' and usado_em is null and cancelado_em is null;
  insert into public.acesso_links (usuario_id, finalidade, token_hash, expira_em)
  values (v_u.id, 'senha', p_token_hash, now() + interval '24 hours');
  return jsonb_build_object('enviar', 'senha', 'email', v_u.email, 'nome', v_u.nome_completo, 'idioma', v_u.idioma);
end $f$;
revoke execute on function public.fn_senha_pedir(text, text) from public, anon, authenticated;

create or replace function public.fn_retorno_pedir(p_email text, p_justificativa text, p_token_hash text)
returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare v_email text := lower(trim(coalesce(p_email, ''))); v_u record; v_sit text; v_n int; v_disj int;
  v_just text := nullif(left(btrim(coalesce(p_justificativa, '')), 1000), '');
begin
  if length(v_email) not between 3 and 254 or v_email not like '%_@_%' or coalesce(p_token_hash, '') !~ '^[0-9a-f]{64}$' then
    return '{}'::jsonb;
  end if;
  v_disj := coalesce((select disjuntor_hora from public.acesso_regras), 300);
  select count(*) into v_n from public.acesso_links where criado_em > now() - interval '1 hour';
  if v_n >= v_disj then
    perform public.fn_acesso_disjuntor_acionar('links', v_n, v_disj);
    return '{}'::jsonb;
  end if;
  select id, nome_completo, email, ativo, bloqueado_inatividade_em, coalesce(idioma_pref::text, 'pt') idioma
    into v_u from public.usuarios where lower(email) = v_email limit 1;
  if v_u.id is null or (v_u.ativo and v_u.bloqueado_inatividade_em is null) then return '{}'::jsonb; end if;
  if (select count(*) from public.acesso_links where usuario_id = v_u.id and criado_em > now() - interval '1 hour') >= 3 then
    return '{}'::jsonb;
  end if;
  if exists (select 1 from public.usuario_pedidos_acesso where usuario_id = v_u.id and tipo = 'liberacao' and status = 'pendente') then
    return '{}'::jsonb;
  end if;
  v_sit := case when v_u.ativo then 'suspensa' else 'desativada' end;
  insert into public.acesso_links (usuario_id, finalidade, token_hash, dados, expira_em)
  values (v_u.id, 'retorno', p_token_hash,
          jsonb_build_object('situacao', v_sit, 'origem', 'entrada', 'justificativa', v_just), now() + interval '24 hours');
  return jsonb_build_object('enviar', 'retorno', 'situacao', v_sit, 'email', v_u.email, 'nome', v_u.nome_completo, 'idioma', v_u.idioma);
end $f$;
revoke execute on function public.fn_retorno_pedir(text, text, text) from public, anon, authenticated;

-- ── 7. Auditor ────────────────────────────────────────────────────────
create or replace function pg_temp.troca(p regprocedure, padrao text, novo text) returns void
language plpgsql as $t$
declare d text; n int;
begin
  d := pg_get_functiondef(p);
  select count(*) into n from regexp_matches(d, padrao, 'g');
  if n <> 1 then raise exception 'troca em %: % ocorrência(s) de %', p, n, padrao; end if;
  execute regexp_replace(d, padrao, novo);
end $t$;

do $$
begin
  -- idempotente: só acrescenta se ainda não estiver lá
  if pg_get_functiondef('public.fn_auditoria_acessos()'::regprocedure) !~ 'Acessos: recuperação de senha travada pelo disjuntor' then
    perform pg_temp.troca('public.fn_auditoria_acessos()'::regprocedure,
      'union all(\s+)select ''baixo'', ''Acessos: e-mail não enviado''',
      $r$union all
  -- disjuntor da recuperação de senha disparou (C21): ninguém recebeu link enquanto esteve ligado
  select 'alto', 'Acessos: recuperação de senha travada pelo disjuntor',
         'Nos últimos 7 dias o disjuntor geral dos pedidos de nova senha disparou ' || count(*) || ' vez(es) (última em '
           || to_char(max(criado_em) at time zone 'America/Rio_Branco', 'DD/MM/YYYY HH24:MI') || ', '
           || max(contagem) || ' na hora, limite ' || max(limite) || '). Enquanto ligado, ninguém recebeu o link de nova senha.',
         'Se não houve motivo real (muita gente pedindo ao mesmo tempo), trate como ataque vindo de muitos endereços. '
           || 'Se o uso real cresceu, aumente acesso_regras.disjuntor_hora por migração.',
         'acesso_regras', null::uuid, 'Disjuntor da recuperação de senha'
    from acesso_disjuntor_acionamentos where criado_em > now() - interval '7 days'
  having count(*) > 0
  union all
  -- origens que passaram do limite por hora (só a 1ª recusa de cada hora fica gravada)
  select 'medio', 'Acessos: pedidos de nova senha acima do limite por origem',
         count(*) || ' vez(es) nos últimos 7 dias um mesmo endereço passou de '
           || (select pedidos_origem_hora from acesso_regras) || ' pedidos de nova senha/voltar a entrar em uma hora '
           || '(última em ' || to_char(max(criado_em) at time zone 'America/Rio_Branco', 'DD/MM/YYYY HH24:MI')
           || '). Os pedidos a mais foram recusados sem aviso a quem pediu.',
         'Muitas vezes seguidas indicam tentativa de travar contas ou descobrir e-mails; nada a fazer se for pontual. '
           || 'O endereço não é guardado (só um resumo, apagado em 24 horas).',
         'acesso_pedidos_origem', null::uuid, 'Pedidos por origem'
    from acesso_pedidos_origem where recusado and criado_em > now() - interval '7 days'
  having count(*) > 0
  union all
  -- origem lida do x-forwarded-for (forjável) em vez do cf-connecting-ip
  select 'info', 'Acessos: origem dos pedidos de senha sem o cabeçalho da Cloudflare',
         count(*) || ' pedido(s) nos últimos 7 dias tiveram a origem lida do x-forwarded-for, que quem pede pode forjar '
           || '(o cf-connecting-ip não veio). O limite por origem fica mais fraco; o disjuntor geral continua valendo.',
         'Confira se o Supabase ainda manda o cabeçalho cf-connecting-ip às Edge Functions e ajuste _shared/origem.ts.',
         'acesso_pedidos_origem', null::uuid, 'Pedidos por origem'
    from acesso_pedidos_origem where fonte <> 'cf' and criado_em > now() - interval '7 days'
  having count(*) > 0
  union all\1select 'baixo', 'Acessos: e-mail não enviado'$r$);
  end if;
end $$;

-- ── 8. Retenção de hora em hora (mesmo sem pedidos novos) ──────────────
do $$ begin
  if not exists (select 1 from cron.job where jobname = 'acesso-origem-retencao') then
    perform cron.schedule('acesso-origem-retencao', '23 * * * *', 'select public.fn_acesso_origem_retencao()');
  end if;
end $$;

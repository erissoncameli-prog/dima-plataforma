-- ════════════════════════════════════════════════════════════════════════
-- Viagens — trocar ou remover o relatório e os cartões de embarque da prestação de contas,
-- só ANTES de validar (pedido do dono, 07/12/2026: "às vezes a pessoa insere o arquivo errado").
--
-- Regras:
--   1. Só com o protocolo em 'aprovado' ou 'em_prestacao'. Depois de "Confirmar realizado"
--      (ou não realizado / cancelado / rejeitado) os campos de arquivo da prestação não mudam
--      mais, por caminho nenhum (VIAGEM_PRESTACAO_VALIDADA).
--   2. Trocar o relatório, trocar um cartão ou remover um cartão = fn_viagem_prestacao_trocar,
--      com motivo (≥ 10). O relatório nunca é retirado, só trocado (é sempre obrigatório).
--      Acrescentar arquivo continua pelo envio da prestação, como antes.
--   3. Quem troca: o próprio viajante (só os arquivos dele), quem criou o protocolo e
--      super_admin, coordenação ou financeiro com o módulo Viagens liberado.
--   4. Nada se apaga: o arquivo antigo fica no bucket e cada troca/remoção vira uma linha em
--      viagem_prestacao_trocas (só inclusão, lida por quem vê o protocolo).
--   5. Trava no banco (trg_viagem_prest_arquivos): usuário logado que tentar substituir ou tirar
--      um arquivo já enviado por fora da função é recusado (VIAGEM_PRESTACAO_TROCA). O link
--      público da prestação (Edge Function com service_role) ainda pode reenviar o relatório
--      enquanto o link vale: a troca fica registrada no histórico com origem 'link_publico'.
-- Testes locais: supabase/tests/viagens/rodar_troca.sh
-- ════════════════════════════════════════════════════════════════════════

-- ── histórico das trocas (sem chave estrangeira: o protocolo continua podendo ser excluído pelo
--    fluxo que já existe; protocolo e viajante ficam como referência) ──────────────────────
create table if not exists public.viagem_prestacao_trocas (
  id               uuid primary key default gen_random_uuid(),
  protocolo_id     uuid not null,
  viajante_id      uuid not null,
  tipo             text not null check (tipo in ('relatorio', 'cartao')),
  acao             text not null check (acao in ('trocar', 'remover')),
  arquivo_anterior text not null,
  nome_anterior    text,
  arquivo_novo     text,
  nome_novo        text,
  motivo           text not null,
  origem           text not null default 'plataforma' check (origem in ('plataforma', 'link_publico')),
  feito_por        uuid,
  criado_em        timestamptz not null default now()
);
create index if not exists viagem_prestacao_trocas_viaj_idx on public.viagem_prestacao_trocas (viajante_id, criado_em);
create index if not exists viagem_prestacao_trocas_prot_idx on public.viagem_prestacao_trocas (protocolo_id);

alter table public.viagem_prestacao_trocas enable row level security;
revoke all on public.viagem_prestacao_trocas from public, anon, authenticated;
grant select on public.viagem_prestacao_trocas to authenticated;
grant all on public.viagem_prestacao_trocas to service_role;

do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public'
                  and tablename = 'viagem_prestacao_trocas' and policyname = 'viagem_prest_trocas_select') then
    create policy viagem_prest_trocas_select on public.viagem_prestacao_trocas
      for select to authenticated using (public.fn_viagem_pode(protocolo_id, 'ver'));
  end if;
end $$;

comment on table public.viagem_prestacao_trocas is
  'Viagens: troca/remoção de relatório e cartões de embarque antes de validar a prestação. Só inclusão; escrita só pelo gatilho trg_viagem_prest_arquivos.';

-- ── quem pode trocar os arquivos da prestação de um viajante ────────────────────────────
create or replace function public.fn_viagem_prest_pode_trocar(p_viajante uuid, p_usuario uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select coalesce(
       exists (select 1 from public.usuarios u
                where u.id = p_usuario and u.ativo
                  and u.perfil::text in ('super_admin', 'coordenacao', 'financeiro')
                  and public.fn_usuario_modulo(p_usuario, 'viagens'))
    or exists (select 1 from public.viagem_viajantes v
                 join public.viagem_protocolos p on p.id = v.protocolo_id
                 join public.usuarios u on u.id = p_usuario and u.ativo
                where v.id = p_viajante
                  and (p.criado_por = p_usuario
                       or public.fn_viagem_dev_usuario_viajante(v.id) = p_usuario)),
    false)
$$;

-- ── trava + histórico em viagem_viajantes ───────────────────────────────────────────────
create or replace function public.fn_trg_viagem_prest_arquivos()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare
  v_sit    text;
  v_uid    uuid := auth.uid();
  v_chave  text := coalesce(current_setting('dima.viagem_prest', true), '');
  v_motivo text := nullif(btrim(coalesce(current_setting('dima.viagem_prest_motivo', true), '')), '');
  v_serv   boolean := coalesce(auth.role(), '') = 'service_role';
  v_old    text[] := coalesce(old.cartoes_embarque_urls, '{}'::text[]);
  v_new    text[] := coalesce(new.cartoes_embarque_urls, '{}'::text[]);
  v_saiu   text[];
  v_entrou text[];
  v_rel_troca boolean;
  v_origem text;
  u        text;
begin
  if new.relatorio_url is not distinct from old.relatorio_url
     and new.relatorio_nome is not distinct from old.relatorio_nome
     and v_new = v_old then
    return new;
  end if;

  select p.situacao::text into v_sit from public.viagem_protocolos p where p.id = new.protocolo_id;
  if v_sit in ('realizado', 'nao_realizado', 'cancelado', 'rejeitado') then
    raise exception 'VIAGEM_PRESTACAO_VALIDADA: a prestação deste protocolo já foi %; o relatório e os cartões de embarque não mudam mais.',
      case v_sit when 'realizado' then 'validada (realizado)' when 'nao_realizado' then 'encerrada (não realizado)'
                 when 'cancelado' then 'encerrada (protocolo cancelado)' else 'encerrada (protocolo rejeitado)' end;
  end if;

  if old.relatorio_url is not null and new.relatorio_url is null then
    raise exception 'VIAGEM_PRESTACAO_TROCA: o relatório de viagem não pode ser retirado, só trocado por outro.';
  end if;

  v_rel_troca := old.relatorio_url is not null and new.relatorio_url is distinct from old.relatorio_url;
  v_saiu   := array(select x from unnest(v_old) x where not (x = any (v_new)));
  v_entrou := array(select x from unnest(v_new) x where not (x = any (v_old)));

  if not v_rel_troca and cardinality(v_saiu) = 0 then
    return new;  -- só acrescentou arquivo (ou só mudou o nome do relatório junto com o primeiro envio)
  end if;

  if v_chave = 'trocar' then
    v_origem := 'plataforma';
    if v_motivo is null then
      raise exception 'VIAGEM_PRESTACAO_TROCA: escreva o motivo da troca.';
    end if;
  elsif v_serv then
    v_origem := 'link_publico';
    v_motivo := coalesce(v_motivo, 'Reenviado pelo próprio viajante no link de prestação de contas (sem login).');
  else
    raise exception 'VIAGEM_PRESTACAO_TROCA: para trocar ou remover um arquivo já enviado, use "Trocar" ou "Remover" no quadro do viajante (pede o motivo e fica no histórico).';
  end if;

  if v_rel_troca then
    insert into public.viagem_prestacao_trocas
      (protocolo_id, viajante_id, tipo, acao, arquivo_anterior, nome_anterior, arquivo_novo, nome_novo, motivo, origem, feito_por)
    values (new.protocolo_id, new.id, 'relatorio', 'trocar', old.relatorio_url, old.relatorio_nome,
            new.relatorio_url, new.relatorio_nome, v_motivo, v_origem, v_uid);
  end if;

  if cardinality(v_saiu) = 1 and cardinality(v_entrou) = 1 then
    insert into public.viagem_prestacao_trocas
      (protocolo_id, viajante_id, tipo, acao, arquivo_anterior, arquivo_novo, motivo, origem, feito_por)
    values (new.protocolo_id, new.id, 'cartao', 'trocar', v_saiu[1], v_entrou[1], v_motivo, v_origem, v_uid);
  else
    foreach u in array v_saiu loop
      insert into public.viagem_prestacao_trocas
        (protocolo_id, viajante_id, tipo, acao, arquivo_anterior, motivo, origem, feito_por)
      values (new.protocolo_id, new.id, 'cartao', 'remover', u, v_motivo, v_origem, v_uid);
    end loop;
  end if;
  return new;
end $$;
revoke all on function public.fn_trg_viagem_prest_arquivos() from public, anon, authenticated;

create or replace trigger trg_viagem_prest_arquivos
  before update of relatorio_url, relatorio_nome, cartoes_embarque_urls on public.viagem_viajantes
  for each row execute function public.fn_trg_viagem_prest_arquivos();

-- ── confere o arquivo novo: no bucket, na pasta do viajante, com a extensão certa ────────
create or replace function public.fn_viagem_prest_arquivo_ok(p_url text, p_protocolo uuid, p_viajante uuid, p_tipo text)
returns text language plpgsql stable security definer set search_path to 'public' as $$
declare v_path text := substring(coalesce(p_url, '') from '/viagens-arquivos/(.+)$');
begin
  if v_path is null
     or v_path not like 'viagens/' || p_protocolo::text || '/viajante-' || p_viajante::text || '/%' then
    return 'o arquivo novo não está na pasta deste viajante. Envie de novo.';
  end if;
  if p_tipo = 'relatorio' and lower(v_path) !~ '\.pdf$' then
    return 'o relatório tem de ser PDF.';
  end if;
  if p_tipo = 'cartao' and lower(v_path) !~ '\.(pdf|jpe?g|png)$' then
    return 'o cartão de embarque tem de ser PDF, JPEG ou PNG.';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'viagens-arquivos' and o.name = v_path) then
    return 'o arquivo novo não foi encontrado no armazenamento. Envie de novo.';
  end if;
  return null;
end $$;
revoke all on function public.fn_viagem_prest_arquivo_ok(text, uuid, uuid, text) from public, anon, authenticated;

-- ── a função da tela ────────────────────────────────────────────────────────────────────
-- p_tipo 'relatorio' | 'cartao'; p_acao 'trocar' | 'remover'; p_indice = posição do cartão (1, 2, …)
create or replace function public.fn_viagem_prestacao_trocar(
  p_viajante uuid, p_tipo text, p_acao text, p_indice integer,
  p_arquivo_url text, p_arquivo_nome text, p_motivo text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  v_uid  uuid := auth.uid();
  v_mot  text := btrim(coalesce(p_motivo, ''));
  v      public.viagem_viajantes%rowtype;
  v_sit  text;
  v_num  text;
  v_arr  text[];
  v_err  text;
begin
  if v_uid is null then raise exception 'VIAGEM_PRESTACAO_TROCA: entre de novo na plataforma.'; end if;
  if p_tipo is null or p_tipo not in ('relatorio', 'cartao') then raise exception 'VIAGEM_PRESTACAO_TROCA: tipo inválido.'; end if;
  if p_acao is null or p_acao not in ('trocar', 'remover') then raise exception 'VIAGEM_PRESTACAO_TROCA: ação inválida.'; end if;
  if p_tipo = 'relatorio' and p_acao = 'remover' then
    raise exception 'VIAGEM_PRESTACAO_TROCA: o relatório de viagem não pode ser retirado, só trocado por outro.';
  end if;
  if length(v_mot) < 10 then raise exception 'VIAGEM_PRESTACAO_TROCA: escreva o motivo (mínimo 10 caracteres).'; end if;

  select * into v from public.viagem_viajantes where id = p_viajante for update;
  if v.id is null then raise exception 'VIAGEM_PRESTACAO_TROCA: viajante não encontrado.'; end if;
  select p.situacao::text, p.numero into v_sit, v_num from public.viagem_protocolos p where p.id = v.protocolo_id for update;

  if not public.fn_viagem_prest_pode_trocar(v.id, v_uid) then
    raise exception 'SEM_PERMISSAO: trocam os arquivos o próprio viajante, quem criou o protocolo, a coordenação e o financeiro.';
  end if;
  if v_sit is null or v_sit not in ('aprovado', 'em_prestacao') then
    raise exception 'VIAGEM_PRESTACAO_VALIDADA: o protocolo % está "%"; os arquivos da prestação só se trocam antes da validação.',
      v_num, v_sit;
  end if;

  if p_acao = 'trocar' then
    v_err := public.fn_viagem_prest_arquivo_ok(p_arquivo_url, v.protocolo_id, v.id, p_tipo);
    if v_err is not null then raise exception 'VIAGEM_PRESTACAO_TROCA: %', v_err; end if;
  end if;

  perform set_config('dima.viagem_prest', 'trocar', true);
  perform set_config('dima.viagem_prest_motivo', v_mot, true);

  if p_tipo = 'relatorio' then
    if v.relatorio_url is null then
      raise exception 'VIAGEM_PRESTACAO_TROCA: este viajante ainda não enviou relatório. Envie pela Prestação de contas.';
    end if;
    if p_arquivo_url = v.relatorio_url then raise exception 'VIAGEM_PRESTACAO_TROCA: o arquivo novo é o mesmo que já está lá.'; end if;
    update public.viagem_viajantes
       set relatorio_url = p_arquivo_url,
           relatorio_nome = coalesce(nullif(btrim(coalesce(p_arquivo_nome, '')), ''), 'relatorio.pdf'),
           relatorio_data = now(), atualizado_em = now()
     where id = v.id;
  else
    v_arr := coalesce(v.cartoes_embarque_urls, '{}'::text[]);
    if p_indice is null or p_indice < 1 or p_indice > cardinality(v_arr) then
      raise exception 'VIAGEM_PRESTACAO_TROCA: cartão de embarque não encontrado (a lista mudou? abra o protocolo de novo).';
    end if;
    if p_acao = 'trocar' then
      if p_arquivo_url = any (v_arr) then raise exception 'VIAGEM_PRESTACAO_TROCA: este arquivo já está entre os cartões.'; end if;
      v_arr[p_indice] := p_arquivo_url;
    else
      v_arr := v_arr[1:p_indice - 1] || v_arr[p_indice + 1:cardinality(v_arr)];
    end if;
    update public.viagem_viajantes
       set cartoes_embarque_urls = v_arr, atualizado_em = now()
     where id = v.id;
  end if;

  perform set_config('dima.viagem_prest', '', true);
  perform set_config('dima.viagem_prest_motivo', '', true);

  select * into v from public.viagem_viajantes where id = p_viajante;
  return jsonb_build_object(
    'relatorio_url', v.relatorio_url, 'relatorio_nome', v.relatorio_nome,
    'cartoes', coalesce(cardinality(v.cartoes_embarque_urls), 0));
end $$;
revoke all on function public.fn_viagem_prestacao_trocar(uuid, text, text, integer, text, text, text) from public, anon;
grant execute on function public.fn_viagem_prestacao_trocar(uuid, text, text, integer, text, text, text) to authenticated;

-- a tela pergunta (só para mostrar os botões): quais viajantes deste protocolo a pessoa pode trocar
create or replace function public.fn_viagem_prest_trocaveis(p_protocolo uuid)
returns uuid[] language sql stable security definer set search_path to 'public' as $$
  select coalesce(array_agg(v.id), '{}'::uuid[])
    from public.viagem_viajantes v
    join public.viagem_protocolos p on p.id = v.protocolo_id
   where v.protocolo_id = p_protocolo
     and p.situacao::text in ('aprovado', 'em_prestacao')
     and auth.uid() is not null
     and public.fn_viagem_prest_pode_trocar(v.id, auth.uid())
$$;
revoke all on function public.fn_viagem_prest_trocaveis(uuid) from public, anon;
grant execute on function public.fn_viagem_prest_trocaveis(uuid) to authenticated;
revoke all on function public.fn_viagem_prest_pode_trocar(uuid, uuid) from public, anon, authenticated;

notify pgrst, 'reload schema';

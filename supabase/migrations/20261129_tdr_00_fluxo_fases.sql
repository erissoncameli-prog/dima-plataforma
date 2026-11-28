-- TDR · Fase 0 do plano de construção do documento (docs/tdr/plano-construcao.md, 29/11/2026)
--
-- Antes: a tela gravava a fase direto em tdrs.status e depois fn_registrar_acao_tdr regravava a fase com
-- o nome antigo (8 TDRs ficaram em 'enviado_unesco'); a devolução tinha motivo só na tela; a "senha" era
-- conferida só no navegador; o técnico não editava em 'pendente_correcao'; ninguém recebia os avisos
-- (tdr_responsaveis vazia); a troca do arquivo e a exclusão de anexo não deixavam rastro.
--
-- Agora:
--   1. fn_tdr_pode_editar / fn_tdr_pode_ver: regra única de quem edita e quem vê o TDR.
--   2. tdrs_update: quem elabora (criador, elaborador, responsável/substituto da atividade) edita em
--      rascunho e em correção; coordenação/super_admin como antes.
--   3. trg_tdr_guarda_fase: tdrs.status só muda com a chave dima.tdr_fase='rpc' (ou as chaves já existentes
--      da licitação e do cancelamento).
--   4. fn_tdr_mudar_fase (só service_role, chamada pela Edge Function tdr-fase depois de
--      conferir a senha no servidor): matriz de transições, motivo ≥ 20 na devolução, registro em tdr_acoes
--      e avisos no sino para a equipe do TDR e a coordenação.
--   5. fn_tdr_fase_agente (só service_role, chamada por analisar-tdr): resultado da análise do agente.
--   6. fn_registrar_acao_tdr não muda mais a fase (só registra ações que não são de fase).
--   7. Rastro do arquivo do TDR (trigger) e anexo retirado com ativo = false (fn_tdr_anexo_remover).
--   8. tdr_versoes: lida só por quem vê o TDR; autor = usuário do login; sem dados de contrato no retrato.
--   9. fn_lic_relancar passa a usar a chave da licitação ao devolver o TDR a 'aprovado'.
--  10. Os 8 TDRs em 'enviado_unesco' passam a 'em_revisao_unesco' (a fase real não muda).

-- ── 1. quem vê e quem edita ──────────────────────────────────────────────
create or replace function public.fn_tdr_pode_ver(p_tdr uuid, p_uid uuid default null)
returns boolean language sql stable security definer set search_path = public as $$
  -- mesma regra da policy tdrs_select; p_uid só vale quando não há sessão (chamada do servidor)
  select coalesce((
    select u.perfil in ('super_admin','coordenacao','financeiro','visualizador')
        or t.criado_por = u.id or t.elaborador_id = u.id or t.responsavel_id = u.id
        or a.responsavel_id = u.id or a.substituto_id = u.id
      from public.usuarios u, public.tdrs t left join public.atividades a on a.id = t.atividade_id
     where u.id = case when auth.uid() is null then p_uid else auth.uid() end and u.ativo
       and t.id = p_tdr), false)
$$;

create or replace function public.fn_tdr_pode_editar(p_tdr uuid, p_uid uuid default null)
returns boolean language sql stable security definer set search_path = public as $$
  -- coordenação/super_admin (com o módulo TDRs): em qualquer fase, como antes.
  -- técnico ligado ao TDR (criador, elaborador, responsável do TDR, responsável/substituto da
  -- atividade): só na elaboração (rascunho) e na correção (pendente_correcao; 'ajustes' = nome antigo).
  select coalesce((
    select case
             when u.perfil in ('super_admin','coordenacao') then public.fn_usuario_modulo(u.id, 'tdrs')
             when u.perfil = 'tecnico' then
               t.status in ('rascunho','pendente_correcao','ajustes')
               and (t.criado_por = u.id or t.elaborador_id = u.id or t.responsavel_id = u.id
                    or a.responsavel_id = u.id or a.substituto_id = u.id
                    or exists (select 1 from public.atividade_responsaveis ar
                                where ar.atividade_id = t.atividade_id and ar.usuario_id = u.id and ar.ativo
                                  and ar.papel in ('responsavel','substituto')))
             else false end
      from public.usuarios u, public.tdrs t left join public.atividades a on a.id = t.atividade_id
     where u.id = case when auth.uid() is null then p_uid else auth.uid() end and u.ativo
       and t.id = p_tdr), false)
$$;

revoke execute on function public.fn_tdr_pode_ver(uuid, uuid) from public, anon;
revoke execute on function public.fn_tdr_pode_editar(uuid, uuid) from public, anon;
grant execute on function public.fn_tdr_pode_ver(uuid, uuid) to authenticated, service_role;
grant execute on function public.fn_tdr_pode_editar(uuid, uuid) to authenticated, service_role;

-- ── 2. editar o TDR ──────────────────────────────────────────────────────
alter policy tdrs_update on public.tdrs to authenticated
  using ((((select public.fn_perfil_atual()) in ('super_admin','coordenacao')) and public.fn_modulo_liberado('tdrs'))
         or public.fn_tdr_pode_editar(id))
  with check ((((select public.fn_perfil_atual()) in ('super_admin','coordenacao')) and public.fn_modulo_liberado('tdrs'))
              or public.fn_tdr_pode_editar(id));

-- ── 3. a fase só muda pela função ────────────────────────────────────────
create or replace function public.fn_trg_tdr_guarda_fase()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.status is distinct from old.status
     and coalesce(current_setting('dima.tdr_fase', true), '') <> 'rpc'
     and coalesce(current_setting('dima.licitacao', true), '') <> 'rpc'
     and coalesce(current_setting('dima.tdr_cancelamento', true), '') <> 'efetivar' then
    raise exception 'TDR_FASE: a fase do TDR % só muda pelos botões do TDR, com a senha, que registram quem, quando e por quê.',
      old.numero using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function public.fn_trg_tdr_guarda_fase() from public, anon, authenticated;
create or replace trigger trg_tdr_guarda_fase before update of status on public.tdrs
  for each row execute function public.fn_trg_tdr_guarda_fase();

-- ── 4. hash do TDR (o que a pessoa viu ao confirmar) ─────────────────────
create or replace function public.fn_tdr_hash(p_tdr uuid)
returns text language sql stable security definer set search_path = public as $$
  select encode(extensions.digest(convert_to(jsonb_build_object(
           'id', t.id, 'numero', t.numero, 'status', t.status, 'versao', t.versao_atual,
           'valor_brl', t.valor_brl, 'valor_usd', t.valor_usd, 'arquivo', t.arquivo_url,
           'objeto', t.objeto_pt, 'escopo', t.escopo_pt, 'atualizado', t.atualizado_em)::text, 'UTF8'), 'sha256'), 'hex')
    from public.tdrs t
   where t.id = p_tdr and (auth.uid() is null or public.fn_tdr_pode_ver(p_tdr))
$$;
revoke execute on function public.fn_tdr_hash(uuid) from public, anon;
grant execute on function public.fn_tdr_hash(uuid) to authenticated, service_role;

-- ── 5. equipe do TDR e avisos no sino ────────────────────────────────────
create or replace function public.fn_tdr_equipe(p_tdr uuid)
returns setof uuid language sql stable security definer set search_path = public as $$
  select distinct x.uid
    from (select t.criado_por as uid from public.tdrs t where t.id = p_tdr
          union all select t.elaborador_id from public.tdrs t where t.id = p_tdr
          union all select t.responsavel_id from public.tdrs t where t.id = p_tdr
          union all select a.responsavel_id from public.tdrs t join public.atividades a on a.id = t.atividade_id where t.id = p_tdr
          union all select a.substituto_id from public.tdrs t join public.atividades a on a.id = t.atividade_id where t.id = p_tdr
          union all select ar.usuario_id from public.tdrs t
                      join public.atividade_responsaveis ar on ar.atividade_id = t.atividade_id and ar.ativo
                                                           and ar.papel in ('responsavel','substituto')
                     where t.id = p_tdr
          union all select tr.usuario_id from public.tdr_responsaveis tr where tr.tdr_id = p_tdr and tr.ativo) x
    join public.usuarios u on u.id = x.uid and u.ativo
   where x.uid is not null
$$;
revoke execute on function public.fn_tdr_equipe(uuid) from public, anon, authenticated;

create or replace function public.fn_tdr_avisar(p_tdr uuid, p_tipo text, p_titulo text, p_mensagem text,
                                                p_ator uuid, p_coordenacao boolean)
returns integer language plpgsql security definer set search_path = public as $$
declare v_n integer;
begin
  insert into public.notificacoes (usuario_id, tipo, titulo, mensagem, link, entidade_tipo, entidade_id)
  select d.uid, p_tipo, p_titulo, p_mensagem, '/pages/tdrs.html?tdr=' || p_tdr, 'tdr', p_tdr
    from (select uid from public.fn_tdr_equipe(p_tdr) as uid
          union
          select u.id from public.usuarios u
           where p_coordenacao and u.ativo and u.perfil = 'coordenacao' and public.fn_usuario_modulo(u.id, 'tdrs')) d
   where d.uid is distinct from p_ator;
  get diagnostics v_n = row_count;
  return v_n;
end $$;
revoke execute on function public.fn_tdr_avisar(uuid, text, text, text, uuid, boolean) from public, anon, authenticated;

-- ── 6. mudar a fase (senha conferida pela Edge Function) ─────────────────
create or replace function public.fn_tdr_fase_rotulo(p text)
returns text language sql immutable as $$
  select case p when 'rascunho' then 'Rascunho' when 'submetido' then 'Submetido'
                when 'pendente_correcao' then 'Pendente de correção' when 'em_avaliacao' then 'Em avaliação'
                when 'em_revisao_unesco' then 'Em revisão UNESCO' when 'aprovado' then 'Aprovado'
                when 'em_licitacao' then 'Em licitação' when 'contratado' then 'Contratado'
                when 'cancelado' then 'Cancelado' else coalesce(p, '—') end
$$;
revoke execute on function public.fn_tdr_fase_rotulo(text) from public, anon;
grant execute on function public.fn_tdr_fase_rotulo(text) to authenticated, service_role;

create or replace function public.fn_tdr_mudar_fase(p_usuario uuid, p_tdr uuid, p_para text, p_motivo text,
                                                    p_hash text, p_dt date default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  t public.tdrs%rowtype;
  v_perfil public.perfil_usuario;
  v_coord boolean;
  v_de text;
  v_motivo text := nullif(btrim(coalesce(p_motivo, '')), '');
  v_acao text; v_tipo text; v_titulo text; v_coord_aviso boolean := false;
  v_acao_id uuid; v_avisados integer := 0;
begin
  if p_usuario is null then raise exception 'TDR_FASE: sessão inválida.'; end if;
  select perfil into v_perfil from public.usuarios where id = p_usuario and ativo;
  if v_perfil is null then raise exception 'TDR_FASE: usuário sem acesso.'; end if;

  select * into t from public.tdrs where id = p_tdr for update;
  if not found then raise exception 'TDR_FASE: TDR não encontrado.'; end if;
  if not public.fn_tdr_pode_ver(p_tdr, p_usuario) then raise exception 'TDR_FASE: sem acesso a este TDR.'; end if;
  if p_hash is distinct from public.fn_tdr_hash(p_tdr) then
    raise exception 'DOCUMENTO_ALTERADO: o TDR % mudou depois que você abriu. Feche e abra de novo para conferir.', t.numero;
  end if;

  -- nomes antigos da fase contam como os atuais
  v_de := case t.status::text when 'ajustes' then 'pendente_correcao' when 'enviado_unesco' then 'em_revisao_unesco'
                              when 'retorno_unesco' then 'em_revisao_unesco' when 'revisao_interna' then 'em_avaliacao'
                              else t.status::text end;
  v_coord := v_perfil in ('super_admin','coordenacao') and public.fn_usuario_modulo(p_usuario, 'tdrs');

  if v_de in ('rascunho','pendente_correcao') and p_para = 'submetido' then
    if not public.fn_tdr_pode_editar(p_tdr, p_usuario) then
      raise exception 'TDR_FASE: só quem elabora o TDR (ou a coordenação) pode submeter.';
    end if;
    v_acao := 'enviado_revisao'; v_tipo := 'tdr_para_revisar'; v_coord_aviso := true;
    v_titulo := 'TDR ' || t.numero || ' submetido para avaliação';
  elsif v_de = 'submetido' and p_para = 'em_avaliacao' then
    if not v_coord then raise exception 'TDR_FASE: só a coordenação abre a avaliação sem a análise do agente.'; end if;
    v_acao := 'aprovado_revisao';
    v_motivo := coalesce(v_motivo, 'Avaliação interna aberta pela coordenação, sem a análise do agente.');
  elsif v_de in ('submetido','em_avaliacao','em_revisao_unesco') and p_para = 'pendente_correcao' then
    if not v_coord then raise exception 'TDR_FASE: só a coordenação devolve o TDR para correção.'; end if;
    if length(coalesce(v_motivo, '')) < 20 then
      raise exception 'TDR_MOTIVO: escreva o motivo da devolução (pelo menos 20 caracteres).';
    end if;
    v_acao := case when v_de = 'em_revisao_unesco' then 'retorno_unesco' else 'devolvido_ajuste' end;
    v_tipo := 'tdr_devolvido';
    v_titulo := 'TDR ' || t.numero || case when v_de = 'em_revisao_unesco' then ' voltou da UNESCO para correção'
                                           else ' devolvido para correção' end;
  elsif v_de = 'em_avaliacao' and p_para = 'em_revisao_unesco' then
    if not v_coord then raise exception 'TDR_FASE: só a coordenação envia o TDR à UNESCO.'; end if;
    v_acao := 'enviado_unesco'; v_tipo := 'tdr_enviado_unesco';
    v_titulo := 'TDR ' || t.numero || ' enviado à UNESCO';
  elsif v_de = 'em_revisao_unesco' and p_para = 'aprovado' then
    if not v_coord then raise exception 'TDR_FASE: só a coordenação registra a aprovação do TDR.'; end if;
    v_acao := 'aprovado_final'; v_tipo := 'tdr_aprovado';
    v_titulo := 'TDR ' || t.numero || ' aprovado';
  elsif v_de = 'em_licitacao' and p_para = 'contratado' then
    if not v_coord then raise exception 'TDR_FASE: só a coordenação registra a contratação.'; end if;
    if p_dt is null then raise exception 'TDR_FASE: informe a data da contratação.'; end if;
    if not exists (select 1 from public.contratos c where c.tdr_id = p_tdr and c.status::text <> 'cancelado') then
      raise exception 'TDR_SEM_CONTRATO: vincule o contrato a este TDR antes de registrar a contratação.';
    end if;
    v_acao := 'contratado';
  else
    raise exception 'TDR_FASE: o TDR % não pode passar de "%" para "%".', t.numero,
      public.fn_tdr_fase_rotulo(v_de), public.fn_tdr_fase_rotulo(p_para);
  end if;

  perform set_config('dima.tdr_fase', 'rpc', true);
  update public.tdrs set
    status            = p_para::public.status_tdr,
    motivo_recusa     = case when p_para = 'pendente_correcao' then v_motivo else motivo_recusa end,
    dt_envio_unesco   = case when p_para = 'em_revisao_unesco' then current_date else dt_envio_unesco end,
    dt_retorno_unesco = case when v_de = 'em_revisao_unesco' then current_date else dt_retorno_unesco end,
    dt_contratacao    = case when p_para = 'contratado' then p_dt else dt_contratacao end,
    atualizado_em     = now()
   where id = p_tdr;
  perform set_config('dima.tdr_fase', '', true);

  insert into public.tdr_acoes (tdr_id, usuario_id, acao, status_anterior, status_novo, comentario)
  values (p_tdr, p_usuario, v_acao, t.status::text, p_para, v_motivo)
  returning id into v_acao_id;

  if v_tipo is not null then
    v_avisados := public.fn_tdr_avisar(p_tdr, v_tipo, v_titulo,
      coalesce(v_motivo, 'Fase: ' || public.fn_tdr_fase_rotulo(p_para)), p_usuario, v_coord_aviso);
  end if;

  return jsonb_build_object('ok', true, 'status', p_para, 'acao_id', v_acao_id, 'avisados', v_avisados,
                            'hash', public.fn_tdr_hash(p_tdr));
end $$;
revoke execute on function public.fn_tdr_mudar_fase(uuid, uuid, text, text, text, date) from public, anon, authenticated;
grant execute on function public.fn_tdr_mudar_fase(uuid, uuid, text, text, text, date) to service_role;

-- ── 7. resultado da análise do agente (analisar-tdr) ─────────────────────
create or replace function public.fn_tdr_fase_agente(p_usuario uuid, p_tdr uuid, p_resultado text, p_resumo text)
returns text language plpgsql security definer set search_path = public as $$
declare
  t public.tdrs%rowtype;
  v_para text := case when p_resultado = 'reprovado' then 'pendente_correcao' else 'em_avaliacao' end;
  v_resumo text := left(coalesce(nullif(btrim(p_resumo), ''), 'sem resumo'), 900);
begin
  if p_usuario is null or not public.fn_tdr_pode_ver(p_tdr, p_usuario) then
    raise exception 'TDR_FASE: sem acesso a este TDR.';
  end if;
  select * into t from public.tdrs where id = p_tdr for update;
  if t.status is distinct from 'submetido' then
    raise exception 'TDR_FASE: o TDR % não está aguardando a análise (fase atual: %).', t.numero,
      public.fn_tdr_fase_rotulo(t.status::text);
  end if;

  perform set_config('dima.tdr_fase', 'rpc', true);
  update public.tdrs set status = v_para::public.status_tdr,
         motivo_recusa = case when v_para = 'pendente_correcao' then 'Análise do agente IA: ' || v_resumo else motivo_recusa end,
         atualizado_em = now()
   where id = p_tdr;
  perform set_config('dima.tdr_fase', '', true);

  -- usuario_id = quem submeteu e pediu a análise (o agente não tem conta)
  insert into public.tdr_acoes (tdr_id, usuario_id, acao, status_anterior, status_novo, comentario)
  values (p_tdr, p_usuario, case when v_para = 'pendente_correcao' then 'devolvido_ajuste' else 'aprovado_revisao' end,
          'submetido', v_para, 'Análise do agente IA (' || coalesce(p_resultado, '?') || '): ' || v_resumo);

  if v_para = 'pendente_correcao' then
    perform public.fn_tdr_avisar(p_tdr, 'tdr_devolvido', 'TDR ' || t.numero || ' precisa de correção (análise do agente)',
                                 v_resumo, p_usuario, false);
  end if;
  return v_para;
end $$;
revoke execute on function public.fn_tdr_fase_agente(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.fn_tdr_fase_agente(uuid, uuid, text, text) to service_role;

-- ── 8. fn_registrar_acao_tdr não muda mais a fase ────────────────────────
create or replace function public.fn_registrar_acao_tdr(p_tdr_id uuid, p_usuario_id uuid, p_acao character varying,
                                                        p_comentario text default null, p_ip character varying default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_status text; v_id uuid;
begin
  if v_uid is null or public.fn_perfil_atual() is null then
    raise exception 'Sem sessão válida.' using errcode = '42501';
  end if;
  if not public.fn_tdr_pode_ver(p_tdr_id) then
    raise exception 'Sem acesso a este TDR.' using errcode = '42501';
  end if;
  if p_acao in ('enviado_revisao','aprovado_revisao','devolvido_ajuste','enviado_unesco','retorno_unesco',
                'aprovado_final','cancelado','em_licitacao','contratado') then
    raise exception 'TDR_FASE: a fase do TDR muda pelos botões do TDR, com a senha.' using errcode = 'P0001';
  end if;
  select status::text into v_status from public.tdrs where id = p_tdr_id;
  insert into public.tdr_acoes (tdr_id, usuario_id, acao, status_anterior, status_novo, comentario, ip_address)
  values (p_tdr_id, v_uid, p_acao, v_status, v_status, p_comentario, p_ip)
  returning id into v_id;
  return v_id;
end $$;
revoke execute on function public.fn_registrar_acao_tdr(uuid, uuid, character varying, text, character varying) from public, anon;
grant execute on function public.fn_registrar_acao_tdr(uuid, uuid, character varying, text, character varying) to authenticated;

-- ── 9. rastro do arquivo do TDR ──────────────────────────────────────────
create or replace function public.fn_trg_tdr_arquivo_rastro()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.arquivo_url is distinct from old.arquivo_url and auth.uid() is not null then
    insert into public.tdr_acoes (tdr_id, usuario_id, acao, status_anterior, status_novo, comentario)
    values (new.id, auth.uid(), 'editado', new.status::text, new.status::text,
            case when old.arquivo_url is null
                 then 'Arquivo do TDR anexado: "' || coalesce(new.arquivo_nome, '?') || '".'
                 else 'Arquivo do TDR trocado: "' || coalesce(old.arquivo_nome, '?') || '" → "' || coalesce(new.arquivo_nome, '?')
                      || '". O arquivo anterior continua guardado: ' || old.arquivo_url end);
  end if;
  return null;
end $$;
revoke execute on function public.fn_trg_tdr_arquivo_rastro() from public, anon, authenticated;
create or replace trigger trg_tdr_arquivo_rastro after update of arquivo_url on public.tdrs
  for each row execute function public.fn_trg_tdr_arquivo_rastro();

-- ── 10. anexo retirado, nunca apagado ────────────────────────────────────
alter table public.tdr_anexos add column if not exists ativo boolean not null default true;
alter table public.tdr_anexos add column if not exists removido_por uuid references public.usuarios(id);
alter table public.tdr_anexos add column if not exists removido_em timestamptz;
alter table public.tdr_anexos add column if not exists motivo_remocao text;

create or replace function public.fn_tdr_anexo_remover(p_anexo uuid, p_motivo text)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); x public.tdr_anexos%rowtype; v_status text;
begin
  select * into x from public.tdr_anexos where id = p_anexo for update;
  if x.id is null or not x.ativo then raise exception 'TDR_ANEXO: anexo não encontrado.'; end if;
  if not (coalesce(public.fn_perfil_atual()::text in ('super_admin','coordenacao'), false) and public.fn_modulo_liberado('tdrs'))
     and not (x.enviado_por = v_uid and public.fn_tdr_pode_editar(x.tdr_id)) then
    raise exception 'TDR_ANEXO: só a coordenação ou quem enviou o anexo (na elaboração) pode retirá-lo.';
  end if;
  if length(btrim(coalesce(p_motivo, ''))) < 5 then raise exception 'TDR_ANEXO: diga por que o anexo sai.'; end if;
  update public.tdr_anexos set ativo = false, removido_por = v_uid, removido_em = now(), motivo_remocao = btrim(p_motivo)
   where id = p_anexo;
  select status::text into v_status from public.tdrs where id = x.tdr_id;
  insert into public.tdr_acoes (tdr_id, usuario_id, acao, status_anterior, status_novo, comentario)
  values (x.tdr_id, v_uid, 'editado', v_status, v_status,
          'Anexo retirado: "' || x.nome || '" — ' || btrim(p_motivo) || '. O arquivo continua guardado.');
end $$;
revoke execute on function public.fn_tdr_anexo_remover(uuid, text) from public, anon;
grant execute on function public.fn_tdr_anexo_remover(uuid, text) to authenticated;

-- ── 11. versões: quem vê, quem gravou, sem dados de contrato ─────────────
alter policy leitura_versoes on public.tdr_versoes to authenticated using (public.fn_tdr_pode_ver(tdr_id));

create or replace function public.fn_trg_tdr_versao_autor()
returns trigger language plpgsql set search_path = public as $$
begin
  if auth.uid() is not null then
    new.usuario_id := auth.uid();
    if new.autor_nome is null then
      select nome_completo into new.autor_nome from public.usuarios where id = auth.uid();
    end if;
  end if;
  -- o retrato guarda só o TDR (o cadastro trazia contratos, fornecedores e atividade junto)
  if jsonb_typeof(new.snapshot_dados) = 'object' then
    new.snapshot_dados := new.snapshot_dados - 'contratos' - 'fornecedores' - 'atividades';
  end if;
  return new;
end $$;
revoke execute on function public.fn_trg_tdr_versao_autor() from public, anon, authenticated;
create or replace trigger trg_tdr_versao_autor before insert on public.tdr_versoes
  for each row execute function public.fn_trg_tdr_versao_autor();

-- ── 12. relançar licitação usa a chave da licitação ──────────────────────
create or replace function public.fn_lic_relancar(p_rodada uuid, p_motivo text)
returns void language plpgsql security definer set search_path = public as $function$
declare r tdr_licitacao_rodadas%rowtype; t tdrs%rowtype; v_uid uuid := auth.uid();
begin
  select * into r from tdr_licitacao_rodadas where id = p_rodada for update;
  if r.id is null then raise exception 'LICITACAO: rodada não encontrada.'; end if;
  if not fn_lic_pode(r.tdr_id) then raise exception 'LICITACAO: sem permissão para esta licitação.'; end if;
  if r.situacao not in ('deserta','fracassada','sem_proposta') or r.medida is not null then
    raise exception 'LICITACAO: só se relança rodada sem êxito e ainda sem medida.';
  end if;
  select * into t from tdrs where id = r.tdr_id for update;
  if t.status <> 'em_licitacao' then raise exception 'LICITACAO: o TDR % não está em licitação.', t.numero; end if;
  if exists (select 1 from tdr_cancelamentos where tdr_id = t.id and status in ('rascunho','em_aprovacao')) then
    raise exception 'LICITACAO: o TDR % tem pedido de cancelamento em andamento — cancele o pedido antes de relançar.', t.numero;
  end if;
  if length(btrim(coalesce(p_motivo, ''))) < 10 then raise exception 'LICITACAO: explique o que muda na nova rodada (mínimo 10 caracteres).'; end if;

  insert into tdr_licitacoes (tdr_id, rodada, modalidade, numero_processo, dt_abertura, resultado, motivo, desfecho, registrado_por)
  values (t.id, r.rodada, r.modalidade, r.numero_processo, r.dt_abertura,
          case r.situacao when 'deserta' then 'deserta' when 'fracassada' then 'fracassada' else 'outro' end,
          coalesce(r.resultado_obs, 'Rodada sem êxito') || ' — relançada: ' || btrim(p_motivo), 'relancada', v_uid)
  on conflict (tdr_id, rodada) do nothing;
  update tdr_licitacao_rodadas set medida = 'relancada', medida_motivo = btrim(p_motivo), medida_em = now(), medida_por = v_uid
   where id = r.id;
  perform set_config('dima.licitacao', 'rpc', true);
  update tdrs set status = 'aprovado', modalidade_licitacao = null, numero_processo = null, dt_licitacao = null, atualizado_em = now()
   where id = t.id;
  perform set_config('dima.licitacao', '', true);
  insert into tdr_acoes (tdr_id, usuario_id, acao, status_anterior, status_novo, comentario)
  values (t.id, v_uid, 'em_licitacao', 'em_licitacao', 'aprovado',
          r.rodada || 'ª rodada (' || r.modalidade || ') sem êxito — relançada: ' || btrim(p_motivo));
  perform fn_lic_fechar_tarefa(r.tarefa_medida_id, 'concluida', v_uid, 'Medida: relançar. ' || btrim(p_motivo));
end $function$;

-- ── 13. os 8 TDRs com o nome antigo da fase ──────────────────────────────
do $$
declare r record; v_uid uuid;
begin
  for r in select id, numero from public.tdrs where status = 'enviado_unesco' loop
    select usuario_id into v_uid from public.tdr_acoes
     where tdr_id = r.id and status_novo = 'enviado_unesco' order by criado_em desc limit 1;
    begin
      perform set_config('dima.tdr_fase', 'rpc', true);
      update public.tdrs set status = 'em_revisao_unesco' where id = r.id;
      perform set_config('dima.tdr_fase', '', true);
      if v_uid is not null then
        insert into public.tdr_acoes (tdr_id, usuario_id, acao, status_anterior, status_novo, comentario)
        values (r.id, v_uid, 'editado', 'enviado_unesco', 'em_revisao_unesco',
                'Correção de registro (29/11/2026): a função antiga gravava "enviado_unesco" ao enviar à UNESCO; '
                || 'a fase certa é "Em revisão UNESCO". A fase real não mudou. Linha em nome de quem fez o envio.');
      end if;
    exception when others then
      -- TDR sem valor (trg_tdr_exige_valor) fica com o nome antigo; fn_tdr_mudar_fase já o trata como em_revisao_unesco
      perform set_config('dima.tdr_fase', '', true);
      raise notice 'TDR % ficou em enviado_unesco: %', r.numero, sqlerrm;
    end;
  end loop;
end $$;

-- Contrato cancelado devolve o TDR (Parte A de docs/contratos/plano-cancelamento-e-cambio.md; pedido do dono 10/12/2026).
--
-- Antes: cancelar o contrato não mexia no TDR, que ficava "contratado" para sempre — e o pedido de cancelamento do TDR
-- recusa TDR contratado. O valor do TDR ficava comprometido na atividade sem caminho para sair.
--
-- Agora, quando o TDR fica sem nenhum contrato fora de "cancelado" (contrato cancelado, desligado do TDR ou removido):
--   1. o TDR volta de "contratado" para "aprovado" (data de contratação e dados da licitação limpos, como na anulação da rodada);
--   2. a economia de contratação liberada dele (planejado − contratado) é estornada, porque a base do cálculo deixou de existir
--      e o TDR pode voltar a contratar pelo valor cheio;
--   3. fica o registro em tdr_acoes e o aviso no sino para a equipe do TDR e a coordenação.
-- O TDR não é cancelado sozinho: a partir de "aprovado" a coordenação contrata de novo ou pede o cancelamento (cadeia com nota técnica).
--
-- Junto: fn_liberar_economia_tdr deixa de somar contrato cancelado como firmado; a trava do modelo oficial (MODELO_PENDENTE) não se
-- aplica a TDR que VOLTA a aprovado (vindo da licitação ou da contratação) — ela é para quem avança, não para quem retorna.
-- O gatilho para contrato removido da tabela fica no 20261219_contrato_cancelado_tdr_sql_editor.sql.

-- ── 1. Devolve o TDR a "aprovado" quando ficou sem contrato válido ─────────────────────────────────────────────
create or replace function public.fn_tdr_reabrir_sem_contrato(p_tdr uuid, p_contrato_numero text, p_como text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  v_uid  uuid := auth.uid();
  t      tdrs%rowtype;
  v_n    integer := 0;
  v_brl  numeric := 0;
  v_txt  text;
begin
  select * into t from tdrs where id = p_tdr for update;
  if t.id is null or t.status::text <> 'contratado' then return null; end if;
  if exists (select 1 from contratos c where c.tdr_id = t.id and c.status::text <> 'cancelado') then return null; end if;

  -- economia liberada deste TDR deixa de existir
  select count(*), coalesce(sum(valor_liberado_brl), 0) into v_n, v_brl
    from contrato_encerramentos where tdr_id = t.id and tipo = 'economia_contratacao' and status = 'ativo';
  if v_n > 0 then
    update contrato_encerramentos
       set status = 'revertido', revertido_por = v_uid, revertido_em = now(),
           motivo_reversao = 'Contrato ' || coalesce(p_contrato_numero, '?') || ' ' || p_como
                             || ': o TDR ' || t.numero || ' voltou a Aprovado e a economia de contratação deixou de existir.'
     where tdr_id = t.id and tipo = 'economia_contratacao' and status = 'ativo';
  end if;

  perform set_config('dima.tdr_fase', 'rpc', true);
  update tdrs set status = 'aprovado', dt_contratacao = null, modalidade_licitacao = null, numero_processo = null,
         dt_licitacao = null, atualizado_em = now()
   where id = t.id;
  perform set_config('dima.tdr_fase', '', true);

  v_txt := 'Contrato ' || coalesce(p_contrato_numero, '?') || ' ' || p_como || ' — o TDR ficou sem contrato e voltou a Aprovado.'
        || case when v_n > 0 then ' Economia liberada estornada: R$ ' || translate(to_char(v_brl, 'FM999,999,990.00'), ',.', '.,') || '.' else '' end
        || ' Contrate de novo ou peça o cancelamento do TDR para liberar o valor.'
        || case when v_uid is null then ' (feito pelo sistema)' else '' end;
  insert into tdr_acoes (tdr_id, usuario_id, acao, status_anterior, status_novo, comentario)
  values (t.id, coalesce(v_uid, t.criado_por), 'editado', 'contratado', 'aprovado', v_txt);

  perform fn_tdr_avisar(t.id, 'tdr_aprovado', 'TDR ' || t.numero || ' voltou a Aprovado', v_txt, v_uid, true);

  return jsonb_build_object('tdr_id', t.id, 'tdr_status', 'aprovado', 'economias_estornadas', v_n, 'economia_brl', v_brl);
end $$;

revoke all on function public.fn_tdr_reabrir_sem_contrato(uuid, text, text) from public, anon, authenticated;

-- ── 2. Gatilho em contratos (cancelado ou trocou de TDR; a remoção usa a mesma função, ver _sql_editor) ─────────
create or replace function public.fn_trg_contrato_cancelado_tdr()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if tg_op = 'UPDATE' then
    if old.tdr_id is null then return null; end if;
    if new.status::text = 'cancelado' and old.status::text <> 'cancelado' and new.tdr_id is not distinct from old.tdr_id then
      perform fn_tdr_reabrir_sem_contrato(old.tdr_id, old.numero, 'cancelado');
    elsif new.tdr_id is distinct from old.tdr_id then
      perform fn_tdr_reabrir_sem_contrato(old.tdr_id, old.numero, 'desligado do TDR');
    end if;
  elsif old.tdr_id is not null and old.status::text <> 'cancelado' then
    perform fn_tdr_reabrir_sem_contrato(old.tdr_id, old.numero, 'removido');
  end if;
  return null;
end $$;

revoke all on function public.fn_trg_contrato_cancelado_tdr() from public, anon, authenticated;

-- nome em ordem alfabética antes de trg_contrato_cobertura_pos: a reavaliação das travas roda depois, já com a economia estornada
create or replace trigger trg_contrato_cancelado_tdr
  after update of status, tdr_id on public.contratos
  for each row execute function public.fn_trg_contrato_cancelado_tdr();

-- ── 3. Trava do modelo oficial só para quem avança ─────────────────────────────────────────────────────────────
create or replace function public.fn_trg_tdr_doc_pendencias()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare c jsonb; v_n integer;
begin
  if new.status::text in ('submetido','em_revisao_unesco','aprovado') and new.status is distinct from old.status
     and old.status::text not in ('em_licitacao','contratado')
     and coalesce(new.doc_modelo, 'provisorio') <> 'provisorio' then
    c := public.fn_tdr_doc_conferir(new.id);
    v_n := coalesce(jsonb_array_length(c), 0);
    if v_n > 0 then
      raise exception 'MODELO_PENDENTE: o TDR tem % pendência(s) no modelo oficial — %. Resolva na aba Documento.',
        v_n, (select string_agg(coalesce(x->>'numero' || ' ', '') || coalesce(x->>'titulo', '') || ': ' || (x->>'msg'), '; ')
                from (select x from jsonb_array_elements(c) x limit 3) q)
        || case when v_n > 3 then ' (e mais ' || (v_n - 3) || ')' else '' end
        using errcode = 'P0001';
    end if;
  end if;
  return new;
end $function$;

-- ── 4. Economia: contrato cancelado não conta como firmado ─────────────────────────────────────────────────────
create or replace function public.fn_liberar_economia_tdr(p_tdr_id uuid, p_justificativa text, p_taxa numeric default null::numeric)
 returns contrato_encerramentos
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_perfil   perfil_usuario;
  v_tdr      record;
  v_firmado  numeric;
  v_contrato uuid;
  v_economia numeric;
  v_uid      uuid := auth.uid();
  v_row      public.contrato_encerramentos;
begin
  v_perfil := fn_perfil_atual();
  if v_perfil is null or v_perfil <> all (array['super_admin'::perfil_usuario,'coordenacao'::perfil_usuario]) or not public.fn_modulo_liberado('tdrs') then
    raise exception 'Sem permissão: apenas coordenação e super admin podem liberar saldo.';
  end if;
  if coalesce(btrim(p_justificativa),'') = '' then
    raise exception 'Justificativa é obrigatória.';
  end if;

  select id, atividade_id, valor_brl, status into v_tdr from public.tdrs where id = p_tdr_id;
  if not found then raise exception 'TDR não encontrado.'; end if;
  if v_tdr.status <> 'contratado' then
    raise exception 'Só é possível liberar economia de TDR já contratado (status atual: %).', v_tdr.status;
  end if;

  select coalesce(sum(valor_total_brl),0) into v_firmado from public.contratos
   where tdr_id = p_tdr_id and status::text <> 'cancelado';
  select id into v_contrato from public.contratos
   where tdr_id = p_tdr_id and status::text <> 'cancelado' order by criado_em nulls last, id limit 1;
  if v_contrato is null then
    raise exception 'Nenhum contrato válido vinculado a este TDR.';
  end if;

  v_economia := coalesce(v_tdr.valor_brl,0) - coalesce(v_firmado,0);
  if v_economia <= 0 then
    raise exception 'Não há economia a liberar (planejado R$ % ≤ firmado R$ %).', coalesce(v_tdr.valor_brl,0), coalesce(v_firmado,0);
  end if;

  if exists (select 1 from public.contrato_encerramentos
             where tdr_id = p_tdr_id and tipo = 'economia_contratacao' and status = 'ativo') then
    raise exception 'Este TDR já tem uma economia liberada ativa. Estorne-a antes de liberar novamente.';
  end if;

  insert into public.contrato_encerramentos (
    contrato_id, atividade_id, tdr_id, tipo,
    valor_liberado_brl, valor_liberado_usd, motivo, produtos_afetados, autorizado_por, status
  ) values (
    v_contrato, v_tdr.atividade_id, p_tdr_id, 'economia_contratacao',
    v_economia,
    case when coalesce(p_taxa,0) > 0 then round(v_economia / p_taxa, 2) else null end,
    btrim(p_justificativa), '[]'::jsonb, v_uid, 'ativo'
  ) returning * into v_row;

  begin
    perform fn_registrar_acao_tdr(p_tdr_id, v_uid, 'economia_liberada',
      'Economia liberada: R$ ' || to_char(v_economia,'FM999G999G990D00') || ' · ' || btrim(p_justificativa), null);
  exception when others then null; end;

  return v_row;
end;
$function$;

notify pgrst, 'reload schema';

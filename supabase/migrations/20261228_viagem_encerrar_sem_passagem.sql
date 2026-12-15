-- 20261228_viagem_encerrar_sem_passagem.sql
-- Pedido do dono (15/12/2026, protocolo VGM-2026-021): "o protocolo já pode ser encerrado; as despesas com as
-- passagens ficam a cargo da UNESCO resolver e depois nos passar".
--
-- Regra nova:
--   1. O reembolso da PASSAGEM não segura mais o protocolo. Com todos os viajantes "não realizada" e nenhuma
--      devolução de DIÁRIAS pendente (aguardando_devolucao/devolvido), o protocolo fecha como 'nao_realizado'.
--      Vale também para 'realizado': só diária pendente impede concluir.
--   2. A devolução da passagem continua aberta depois do encerramento ('aguardando_unesco'): quando a UNESCO/agência
--      informar o resultado, o financeiro confirma como antes (com a senha), e o lançamento de devolução entra no TDR.
--   3. Pedir o reembolso da passagem à UNESCO pelo botão passa a ser OPCIONAL (a UNESCO é quem resolve).
--      O envio à UNESCO continua obrigatório antes de confirmar só nas DIÁRIAS (comprovante, envio automático).
--   4. Os protocolos já em condição de fechar pela regra nova fecham agora (VGM-2026-021), em nome de quem
--      confirmou a última devolução de diárias.

-- ── 1. fechar como 'não realizado' (uma regra só, usada pela confirmação e pela carga) ──────────────
create or replace function public.fn_viagem_encerrar_nao_realizado(p_protocolo uuid, p_usuario uuid)
returns boolean language plpgsql security definer set search_path to 'public' as $$
declare
  p        viagem_protocolos%rowtype;
  v_pass   int;
begin
  select * into p from viagem_protocolos where id = p_protocolo for update;
  if p.id is null or p.situacao not in ('aprovado','em_prestacao') then return false; end if;
  -- todos os viajantes com item têm desfecho "não realizada" (e há pelo menos um)
  if exists (select 1 from viagem_viajantes x where x.protocolo_id = p.id
              and coalesce(x.desfecho, '') <> 'nao_realizada' and (x.tem_passagem or x.tem_diaria))
     or not exists (select 1 from viagem_viajantes x where x.protocolo_id = p.id and x.desfecho = 'nao_realizada') then
    return false;
  end if;
  -- só a devolução de diárias segura o protocolo; a passagem segue com a UNESCO depois do encerramento
  if exists (select 1 from viagem_devolucoes y where y.protocolo_id = p.id
              and y.status in ('aguardando_devolucao','devolvido')) then
    return false;
  end if;
  perform set_config('dima.viagem', 'devolucao', true);
  update viagem_protocolos set situacao = 'nao_realizado', realizado_por = p_usuario, realizado_em = now(),
         atualizado_em = now()
   where id = p.id;
  perform set_config('dima.viagem', '', true);

  select count(*) into v_pass from viagem_devolucoes y
   where y.protocolo_id = p.id and y.componente = 'passagem' and y.status = 'aguardando_unesco';
  -- a tarefa do financeiro sobre a passagem continua aberta: registra que o protocolo já fechou
  if v_pass > 0 then
    insert into tarefa_comentarios (tarefa_id, autor_id, corpo, origem)
    select y.tarefa_financeiro_id, coalesce(p_usuario, y.criado_por),
           'O protocolo ' || p.numero || ' foi encerrado como "não realizado" (plataforma). O reembolso desta passagem '
           || 'fica a cargo da UNESCO/agência: quando a UNESCO informar o resultado, confirme aqui em Viagens › protocolo '
           || p.numero || ' › "Confirmar". Pedir à UNESCO pelo botão é opcional.', 'painel'
      from viagem_devolucoes y
      join tarefas t on t.id = y.tarefa_financeiro_id and t.status not in ('concluida','cancelada')
     where y.protocolo_id = p.id and y.componente = 'passagem' and y.status = 'aguardando_unesco'
       and coalesce(p_usuario, y.criado_por) is not null;
  end if;
  return true;
end $$;
revoke all on function public.fn_viagem_encerrar_nao_realizado(uuid, uuid) from public, anon, authenticated;
grant execute on function public.fn_viagem_encerrar_nao_realizado(uuid, uuid) to service_role;

-- ── 2. confirmação: o fechamento passa pela função acima ─────────────────────────────────────────
create or replace function public.fn_viagem_devolucao_confirmar(p_usuario_id uuid, p_devolucao uuid, p_forma text, p_valor_creditado_brl numeric, p_credito_companhia_brl numeric, p_cotacao numeric, p_documento_url text, p_documento_nome text, p_documento_sha256 text, p_observacao text, p_hash text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  d       viagem_devolucoes%rowtype;
  p       viagem_protocolos%rowtype;
  ef      execucao_financeira%rowtype;
  v_nome  text;
  v_perfil text;
  v_part  text;
  v_obs   text := nullif(btrim(coalesce(p_observacao, '')), '');
  v_cred  numeric := 0;
  v_custo numeric := 0;
  v_ccia  numeric := null;
  v_cot   numeric; v_orig text; v_usd numeric;
  v_est   uuid;
  v_hoje  date := (now() at time zone 'America/Rio_Branco')::date;
  v_path  text;
  v_fim   boolean := false;
  v_pass  int;
begin
  select * into d from viagem_devolucoes where id = p_devolucao for update;
  if d.id is null then raise exception 'DEVOLUCAO: devolução não encontrada.'; end if;
  select * into p from viagem_protocolos where id = d.protocolo_id for update;
  select perfil::text into v_perfil from usuarios where id = p_usuario_id and ativo;
  if v_perfil is null or v_perfil not in ('financeiro','super_admin') or not public.fn_usuario_modulo(p_usuario_id, 'viagens') then
    raise exception 'SEM_PERMISSAO: confirma a devolução o financeiro (ou super_admin).';
  end if;
  v_part := fn_viagem_participa(p.id, p_usuario_id);
  if v_part = 'solicitante' then
    raise exception 'SEGREGACAO: quem pediu a viagem não confirma a devolução dela.';
  elsif v_part = 'viajante' then
    raise exception 'SEGREGACAO: quem viaja neste protocolo não confirma a própria devolução.';
  end if;
  if p_hash is distinct from fn_viagem_devolucao_hash(d.id) then
    raise exception 'DOCUMENTO_ALTERADO: a devolução mudou depois que você abriu. Recarregue e confira.';
  end if;
  select * into ef from execucao_financeira where id = d.lancamento_id;
  if ef.id is null or ef.situacao <> 'pago' then
    raise exception 'DEVOLUCAO: o lançamento original não está pago.';
  end if;

  if d.componente = 'diaria' then
    if d.status <> 'devolvido' then raise exception 'DEVOLUCAO: aguardando o comprovante do viajante.'; end if;
    if coalesce(p_forma, 'deposito') <> 'deposito' then raise exception 'DEVOLUCAO: diária volta por depósito.'; end if;
    v_cred := round(coalesce(p_valor_creditado_brl, d.valor_informado_brl), 2);
    if v_cred <= 0 or v_cred > d.valor_pago_brl + 0.005 then
      raise exception 'DEVOLUCAO: valor creditado inválido (entre R$ 0,01 e %).', fn_viagem_dev_brl(d.valor_pago_brl);
    end if;
    if abs(v_cred - d.valor_informado_brl) > 0.005 and coalesce(length(v_obs), 0) < 10 then
      raise exception 'DEVOLUCAO: o valor confirmado difere do informado pelo viajante — explique na observação.';
    end if;
  else
    if d.status <> 'aguardando_unesco' then raise exception 'DEVOLUCAO: esta passagem já foi tratada.'; end if;
    if p_forma = 'reembolso_dinheiro' then
      v_cred := round(coalesce(p_valor_creditado_brl, 0), 2);
      if v_cred <= 0 or v_cred > d.valor_previsto_brl + 0.005 then
        raise exception 'DEVOLUCAO: reembolso inválido (entre R$ 0,01 e o valor do bilhete, %).', fn_viagem_dev_brl(d.valor_previsto_brl);
      end if;
      v_custo := d.valor_previsto_brl - v_cred;
    elsif p_forma = 'credito_companhia' then
      v_ccia := round(coalesce(p_credito_companhia_brl, 0), 2);
      if v_ccia <= 0 or v_ccia > d.valor_previsto_brl + 0.005 then
        raise exception 'DEVOLUCAO: crédito inválido (entre R$ 0,01 e o valor do bilhete, %).', fn_viagem_dev_brl(d.valor_previsto_brl);
      end if;
      v_custo := d.valor_previsto_brl - v_ccia;
    elsif p_forma = 'sem_reembolso' then
      v_custo := d.valor_previsto_brl;
      if coalesce(length(v_obs), 0) < 10 then raise exception 'DEVOLUCAO: sem reembolso — explique na observação.'; end if;
    else
      raise exception 'DEVOLUCAO: escolha reembolso em dinheiro, crédito com a companhia ou sem reembolso.';
    end if;
    if p_documento_url is null then
      raise exception 'DEVOLUCAO: anexe o documento da UNESCO/agência com o resultado (reembolso, crédito ou custo).';
    end if;
  end if;

  if p_documento_url is not null then
    if coalesce(p_documento_sha256, '') !~ '^[0-9a-f]{64}$' then raise exception 'DEVOLUCAO: documento sem SHA-256.'; end if;
    v_path := substring(p_documento_url from '/viagens-arquivos/(.+)$');
    if v_path is null or v_path not like 'devolucoes/' || d.protocolo_id || '/%'
       or not exists (select 1 from storage.objects o where o.bucket_id = 'viagens-arquivos' and o.name = v_path) then
      raise exception 'DEVOLUCAO: o documento não foi encontrado no armazenamento. Envie o arquivo de novo.';
    end if;
  end if;

  if coalesce(p_cotacao, 0) > 0 then
    v_cot := round(p_cotacao, 4); v_orig := 'unesco_informada';
  else
    v_cot := round(ef.valor_brl / nullif(coalesce(ef.valor_usd_unesco, ef.valor_usd), 0), 4); v_orig := 'pagamento_original';
  end if;
  if coalesce(v_cot, 0) <= 0 then raise exception 'DEVOLUCAO: informe o câmbio da UNESCO (o pagamento original não tem US$).'; end if;
  v_usd := round(v_cred / v_cot, 2);

  if v_cred > 0 then
    select nome into v_nome from viagem_viajantes where id = d.viajante_id;
    perform set_config('dima.viagem_devolucao', 'confirmar', true);
    insert into execucao_financeira (atividade_id, tdr_id, descricao, valor_brl, valor_usd, valor_usd_unesco,
                                     cotacao_uso, cotacao_unesco, cotacao_travada_em, dt_vencimento, dt_pagamento,
                                     situacao, elemento_despesa, criado_por, pago_por, observacoes, estorno_de)
    values (ef.atividade_id, ef.tdr_id,
            'Devolução ' || d.numero || ' — ' || p.numero || ' — '
              || case d.componente when 'diaria' then 'diárias' else 'passagem' end || ' — ' || coalesce(v_nome, ''),
            -v_cred, -v_usd, case when v_orig = 'unesco_informada' or ef.valor_usd_unesco is not null then -v_usd end,
            v_cot, case when v_orig = 'unesco_informada' then v_cot end, now(),
            coalesce(d.dt_devolucao, v_hoje), coalesce(d.dt_devolucao, v_hoje),
            'pago', ef.elemento_despesa, p_usuario_id, p_usuario_id,
            'Devolução de ' || case d.componente when 'diaria' then 'diárias' else 'passagem' end
              || ' do lançamento original. ' || coalesce(v_obs, ''),
            ef.id)
    returning id into v_est;
    perform set_config('dima.viagem_devolucao', '', true);
  end if;

  update viagem_devolucoes set status = 'confirmado',
         forma = coalesce(p_forma, case when d.componente = 'diaria' then 'deposito' end),
         valor_creditado_brl = v_cred, custo_cancelamento_brl = case when d.componente = 'passagem' then round(v_custo, 2) end,
         credito_companhia_brl = v_ccia, cotacao_usd = v_cot, cotacao_origem = v_orig, valor_creditado_usd = v_usd,
         documento_url = p_documento_url, documento_nome = p_documento_nome, documento_sha256 = p_documento_sha256,
         observacao = v_obs, estorno_lancamento_id = v_est, hash = p_hash,
         confirmado_por = p_usuario_id, confirmado_em = now(), atualizado_em = now()
   where id = d.id;

  perform fn_viagem_dev_fechar_tarefa(d.tarefa_financeiro_id, 'concluida', p_usuario_id,
    'Confirmado: ' || fn_viagem_dev_brl(v_cred) || ' de volta ao TDR'
    || case when d.componente = 'passagem' then ' · custo de cancelamento ' || fn_viagem_dev_brl(v_custo) else '' end || '.');
  perform fn_viagem_dev_fechar_tarefa(d.tarefa_viajante_id, 'concluida', p_usuario_id, 'Devolução confirmada pelo financeiro.');

  -- todos os viajantes não realizaram e nenhuma diária pendente ⇒ 'nao_realizado' (passagem segue com a UNESCO)
  v_fim := fn_viagem_encerrar_nao_realizado(p.id, p_usuario_id);
  select count(*) into v_pass from viagem_devolucoes y
   where y.protocolo_id = p.id and y.componente = 'passagem' and y.status = 'aguardando_unesco';

  if p.criado_por is not null then
    insert into notificacoes (usuario_id, tipo, titulo, mensagem, lida, link, entidade_tipo, entidade_id)
    values (p.criado_por, 'viagem_prestacao', 'Devolução confirmada — ' || p.numero,
            d.numero || ': ' || fn_viagem_dev_brl(v_cred) || ' de volta ao TDR'
              || case when v_fim and v_pass > 0 then '. Protocolo encerrado como não realizado; o reembolso das passagens segue com a UNESCO.'
                      when v_fim then '. Protocolo encerrado como não realizado.' else '.' end,
            false, 'viagens.html', 'viagem_protocolos', p.id);
  end if;

  return jsonb_build_object('status', 'confirmado', 'creditado_brl', v_cred, 'creditado_usd', v_usd,
                            'custo_cancelamento_brl', case when d.componente = 'passagem' then round(v_custo, 2) end,
                            'lancamento_devolucao', v_est, 'protocolo_encerrado', v_fim);
end $function$;
revoke all on function public.fn_viagem_devolucao_confirmar(uuid, uuid, text, numeric, numeric, numeric, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.fn_viagem_devolucao_confirmar(uuid, uuid, text, numeric, numeric, numeric, text, text, text, text, text) to service_role;

-- ── 3. 'realizado': só diária pendente impede concluir ───────────────────────────────────────────
create or replace function public.fn_trg_viagem_guarda_decisao()
returns trigger language plpgsql set search_path to 'public' as $$
begin
  if coalesce(current_setting('dima.viagem', true), '') in ('decidir','devolucao') then return new; end if;
  if tg_op = 'INSERT' then
    if new.situacao not in ('rascunho','solicitado') or new.aprovado_por is not null or new.aprovado_em is not null then
      raise exception 'VIAGEM_DECISAO: protocolo novo nasce como rascunho ou solicitado.';
    end if;
    return new;
  end if;
  if new.situacao is distinct from old.situacao and (
       (old.situacao = 'solicitado' and new.situacao in ('aprovado','rejeitado','rascunho'))
    or (new.situacao = 'aprovado' and old.situacao is distinct from 'em_prestacao')
    or new.situacao = 'rejeitado'
    or (old.situacao in ('aprovado','em_prestacao','realizado') and new.situacao in ('rascunho','solicitado'))
  ) then
    raise exception 'VIAGEM_DECISAO: aprovar, devolver ou rejeitar o protocolo só pela tela de Viagens, com a senha — e nunca por quem pediu ou viaja.';
  end if;
  if new.situacao is distinct from old.situacao and (new.situacao = 'nao_realizado' or old.situacao = 'nao_realizado') then
    raise exception 'VIAGEM_DEVOLUCAO: "não realizado" só é definido pela confirmação das devoluções e não volta.';
  end if;
  if new.situacao = 'realizado' and old.situacao is distinct from 'realizado' then
    -- o reembolso da passagem fica com a UNESCO e não segura o protocolo
    if exists (select 1 from public.viagem_devolucoes y where y.protocolo_id = new.id
                and y.status in ('aguardando_devolucao','devolvido')) then
      raise exception 'VIAGEM_DEVOLUCAO: há devolução de diárias pendente neste protocolo. Confirme as devoluções antes de concluir.';
    end if;
    if not exists (select 1 from public.viagem_viajantes x where x.protocolo_id = new.id
                    and coalesce(x.desfecho, '') <> 'nao_realizada' and (x.tem_passagem or x.tem_diaria))
       and exists (select 1 from public.viagem_viajantes x where x.protocolo_id = new.id and x.desfecho = 'nao_realizada') then
      raise exception 'VIAGEM_DEVOLUCAO: nenhum viajante realizou a viagem — o protocolo termina como "não realizado".';
    end if;
  end if;
  if new.aprovado_por is distinct from old.aprovado_por or new.aprovado_em is distinct from old.aprovado_em then
    raise exception 'VIAGEM_DECISAO: quem aprovou e quando só são gravados pela aprovação.';
  end if;
  return new;
end $$;

-- ── 4. envio à UNESCO antes de confirmar: obrigatório só nas diárias ─────────────────────────────
create or replace function public.fn_trg_viagem_dev_exige_unesco()
returns trigger language plpgsql set search_path to 'public' as $$
begin
  if new.componente = 'diaria' and new.status = 'confirmado' and old.status is distinct from 'confirmado'
     and new.unesco_enviado_em is null then
    raise exception 'DEVOLUCAO_SEM_UNESCO: envie a devolução à UNESCO (botão "Enviar à UNESCO") antes de confirmar.';
  end if;
  return new;
end $$;

create or replace function public.fn_viagem_devolucao_pode_confirmar(p_devolucao uuid)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare d viagem_devolucoes%rowtype; v_perfil text; v_part text;
begin
  if auth.uid() is null then return jsonb_build_object('pode', false); end if;
  select * into d from viagem_devolucoes where id = p_devolucao;
  if d.id is null or d.status not in ('devolvido','aguardando_unesco') then return jsonb_build_object('pode', false); end if;
  select perfil::text into v_perfil from usuarios where id = auth.uid() and ativo;
  if v_perfil is null or v_perfil not in ('financeiro','super_admin') or not public.fn_usuario_modulo(auth.uid(), 'viagens') then
    return jsonb_build_object('pode', false);
  end if;
  v_part := fn_viagem_participa(d.protocolo_id, auth.uid());
  if v_part is not null then return jsonb_build_object('pode', false, 'bloqueio', v_part); end if;
  -- só a diária precisa ter ido à UNESCO; a passagem é resolvida pela UNESCO/agência e confirmada quando ela informar
  if d.componente = 'diaria' and d.unesco_enviado_em is null then return jsonb_build_object('pode', false, 'falta_unesco', true); end if;
  return jsonb_build_object('pode', true, 'hash', fn_viagem_devolucao_hash(d.id));
end $$;
revoke all on function public.fn_viagem_devolucao_pode_confirmar(uuid) from public, anon;
grant execute on function public.fn_viagem_devolucao_pode_confirmar(uuid) to authenticated;

-- ── 5. fechar agora os protocolos que já cumprem a regra nova (VGM-2026-021) ──────────────────────
do $$
declare r record; v_quem uuid;
begin
  for r in
    select p.id, p.numero from viagem_protocolos p
     where p.situacao in ('aprovado','em_prestacao')
       and exists (select 1 from viagem_devolucoes y where y.protocolo_id = p.id
                    and y.componente = 'passagem' and y.status = 'aguardando_unesco')
  loop
    -- em nome de quem confirmou a última devolução de diárias do protocolo
    select y.confirmado_por into v_quem from viagem_devolucoes y
     where y.protocolo_id = r.id and y.status = 'confirmado' order by y.confirmado_em desc nulls last limit 1;
    if public.fn_viagem_encerrar_nao_realizado(r.id, v_quem) then
      raise notice 'encerrado como não realizado: %', r.numero;
      insert into notificacoes (usuario_id, tipo, titulo, mensagem, lida, link, entidade_tipo, entidade_id)
      select p.criado_por, 'viagem_prestacao', 'Protocolo encerrado — ' || p.numero,
             'Protocolo encerrado como não realizado: as diárias foram devolvidas e confirmadas; o reembolso das passagens segue com a UNESCO.',
             false, 'viagens.html', 'viagem_protocolos', p.id
        from viagem_protocolos p where p.id = r.id and p.criado_por is not null;
    end if;
  end loop;
end $$;

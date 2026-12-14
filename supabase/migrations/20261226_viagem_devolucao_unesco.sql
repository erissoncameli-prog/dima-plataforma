-- ════════════════════════════════════════════════════════════════════════
-- Viagens: devolução enviada à UNESCO antes da confirmação (14/12/2026)
-- Pedido do dono a partir do VGM-2026-021: depois que o viajante devolve as diárias e anexa o comprovante,
-- o comprovante tem de seguir para a UNESCO (dona da conta), que confirma o crédito e o câmbio; só então o
-- financeiro confirma. Para a passagem, o pedido de reembolso também sai pela plataforma.
--
-- Regras:
--   1. "Enviar à UNESCO" por BOTÃO (nunca automático): financeiro, coordenação ou super_admin ativos, com o
--      módulo Viagens, que NÃO estejam no protocolo (mesma segregação da confirmação).
--      Diária: só com o comprovante anexado e ainda não confirmada (status 'devolvido').
--      Passagem: só 'aguardando_unesco'.
--   2. O e-mail sai pela Edge Function notificar-unesco-conclusao (acao 'devolucao'), que reserva
--      (fn_viagem_dev_unesco_reservar: trava contra envio em dobro) e registra (fn_viagem_dev_unesco_registrar:
--      data, quem, contagem, linha em viagem_notif_log 'devolucao_unesco', comentário na tarefa do financeiro).
--      As duas só para service_role.
--   3. Confirmar a devolução (diária ou passagem) exige o envio à UNESCO: trg_viagem_dev_exige_unesco recusa
--      status 'confirmado' sem unesco_enviado_em (DEVOLUCAO_SEM_UNESCO), e fn_viagem_devolucao_pode_confirmar
--      responde falta_unesco para a tela.
--   4. Comprovante trocado pelo viajante depois do envio ⇒ o envio perde efeito (a UNESCO recebeu o antigo):
--      fn_viagem_devolucao_informar limpa unesco_enviado_em. O histórico dos envios fica no viagem_notif_log.
--   5. Nenhuma situação nova no check de viagem_devolucoes.status (mudar o check exigiria SQL Editor): o
--      "enviado à UNESCO" é a coluna unesco_enviado_em.
-- ════════════════════════════════════════════════════════════════════════

alter table public.viagem_devolucoes add column if not exists unesco_enviado_em timestamptz;
alter table public.viagem_devolucoes add column if not exists unesco_enviado_por uuid references public.usuarios(id);
alter table public.viagem_devolucoes add column if not exists unesco_envios integer not null default 0;
alter table public.viagem_devolucoes add column if not exists unesco_envio_trava_ate timestamptz;

comment on column public.viagem_devolucoes.unesco_enviado_em is
  'Último envio válido da devolução à UNESCO (comprovante das diárias ou pedido de reembolso da passagem). Sem ele a devolução não se confirma. Gravado só por fn_viagem_dev_unesco_registrar; limpo se o comprovante for trocado.';
comment on column public.viagem_devolucoes.unesco_envios is 'Quantos e-mails desta devolução já saíram para a UNESCO (inclui reenvios).';
comment on column public.viagem_devolucoes.unesco_envio_trava_ate is
  'Trava do e-mail à UNESCO: até quando novo envio é recusado (em andamento ou intervalo de 2 min). Só fn_viagem_dev_unesco_reservar/_registrar.';

-- ── quem pode enviar (texto do motivo ou NULL = pode) ───────────────────
create or replace function public.fn_viagem_dev_unesco_bloqueio(p_devolucao uuid, p_usuario uuid)
returns text language plpgsql stable security definer set search_path to 'public' as $$
declare d viagem_devolucoes%rowtype; v_perfil text; v_part text;
begin
  select * into d from viagem_devolucoes where id = p_devolucao;
  if d.id is null then return 'DEVOLUCAO: devolução não encontrada.'; end if;
  select perfil::text into v_perfil from usuarios where id = p_usuario and ativo;
  if v_perfil is null or v_perfil not in ('financeiro','coordenacao','super_admin')
     or not coalesce(public.fn_usuario_modulo(p_usuario, 'viagens'), false) then
    return 'SEM_PERMISSAO: envia a devolução à UNESCO o financeiro, a coordenação ou o super_admin.';
  end if;
  v_part := fn_viagem_participa(d.protocolo_id, p_usuario);
  if v_part is not null then
    return 'SEGREGACAO: ' || case when v_part = 'viajante' then 'quem viaja' else 'quem pediu a viagem' end
        || ' neste protocolo não envia a devolução à UNESCO.';
  end if;
  if d.componente = 'diaria' and (d.status is distinct from 'devolvido' or d.comprovante_url is null) then
    return 'DEVOLUCAO: só vai à UNESCO a devolução de diárias com o comprovante anexado e ainda não confirmada.';
  end if;
  if d.componente = 'passagem' and d.status is distinct from 'aguardando_unesco' then
    return 'DEVOLUCAO: esta passagem já foi tratada.';
  end if;
  return null;
end $$;

-- a tela pergunta (só exibição)
create or replace function public.fn_viagem_devolucao_pode_enviar_unesco(p_devolucao uuid)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare v text; d viagem_devolucoes%rowtype;
begin
  if auth.uid() is null then return jsonb_build_object('pode', false); end if;
  select * into d from viagem_devolucoes where id = p_devolucao;
  if d.id is null then return jsonb_build_object('pode', false); end if;
  v := fn_viagem_dev_unesco_bloqueio(p_devolucao, auth.uid());
  return jsonb_build_object('pode', v is null,
    'bloqueio', case when v like 'SEGREGACAO%' then fn_viagem_participa(d.protocolo_id, auth.uid()) end,
    'motivo', regexp_replace(coalesce(v, ''), '^[A-Z_]+:\s*', ''));
end $$;

-- ── reserva do envio (só service_role, chamada pela Edge Function) ──────
create or replace function public.fn_viagem_dev_unesco_reservar(p_usuario uuid, p_devolucao uuid, p_segundos int default 300)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v text; v_ok uuid;
begin
  v := fn_viagem_dev_unesco_bloqueio(p_devolucao, p_usuario);
  if v is not null then raise exception '%', v; end if;
  update viagem_devolucoes set unesco_envio_trava_ate = now() + make_interval(secs => greatest(p_segundos, 30))
   where id = p_devolucao and (unesco_envio_trava_ate is null or unesco_envio_trava_ate <= now())
  returning id into v_ok;
  if v_ok is null then
    raise exception 'ENVIO_EM_ANDAMENTO: o e-mail desta devolução está sendo enviado ou acabou de ser enviado. Aguarde 2 minutos.';
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- ── registro do envio (só service_role) ─────────────────────────────────
-- p_enviado = false: o e-mail falhou ⇒ só solta a trava.
create or replace function public.fn_viagem_dev_unesco_registrar(p_usuario uuid, p_devolucao uuid, p_enviado boolean,
                                                                 p_anexos int default 0)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare d viagem_devolucoes%rowtype; p viagem_protocolos%rowtype; v_nome text; v_quando text;
begin
  select * into d from viagem_devolucoes where id = p_devolucao for update;
  if d.id is null then raise exception 'DEVOLUCAO: devolução não encontrada.'; end if;
  if not coalesce(p_enviado, false) then
    update viagem_devolucoes set unesco_envio_trava_ate = null where id = d.id;
    return jsonb_build_object('ok', true, 'registrado', false);
  end if;
  select * into p from viagem_protocolos where id = d.protocolo_id;
  update viagem_devolucoes
     set unesco_enviado_em = now(), unesco_enviado_por = p_usuario, unesco_envios = coalesce(unesco_envios, 0) + 1,
         unesco_envio_trava_ate = now() + interval '120 seconds', atualizado_em = now()
   where id = d.id;
  insert into viagem_notif_log (protocolo_id, evento, total_enviados, enviado_por)
  values (d.protocolo_id, 'devolucao_unesco', 1, p_usuario);

  if d.tarefa_financeiro_id is not null
     and exists (select 1 from tarefas t where t.id = d.tarefa_financeiro_id and t.status not in ('concluida','cancelada')) then
    select nome into v_nome from viagem_viajantes where id = d.viajante_id;
    v_quando := to_char(now() at time zone 'America/Rio_Branco', 'DD/MM/YYYY HH24:MI');
    insert into tarefa_comentarios (tarefa_id, autor_id, corpo, origem)
    values (d.tarefa_financeiro_id, p_usuario,
      case when d.componente = 'diaria'
        then 'Comprovante de devolução das diárias (' || d.numero || ', ' || coalesce(v_nome, '') || ') enviado à UNESCO em '
             || v_quando || '. Quando a UNESCO confirmar o crédito e o câmbio, confirme em Viagens › protocolo '
             || p.numero || ' › "Confirmar" (pede a senha).'
        else 'Pedido de reembolso da passagem (' || d.numero || ', ' || coalesce(v_nome, '') || ') enviado à UNESCO em '
             || v_quando || '. Quando a UNESCO/agência informar o resultado, registre em Viagens › protocolo '
             || p.numero || ' › "Confirmar" (pede a senha).'
      end, 'painel');
  end if;
  return jsonb_build_object('ok', true, 'registrado', true);
end $$;

-- ── confirmar exige o envio à UNESCO ────────────────────────────────────
create or replace function public.fn_trg_viagem_dev_exige_unesco()
returns trigger language plpgsql set search_path to 'public' as $$
begin
  if new.status = 'confirmado' and old.status is distinct from 'confirmado' and new.unesco_enviado_em is null then
    raise exception 'DEVOLUCAO_SEM_UNESCO: envie a devolução à UNESCO (botão "Enviar à UNESCO") antes de confirmar.';
  end if;
  return new;
end $$;
create or replace trigger trg_viagem_dev_exige_unesco
  before update on public.viagem_devolucoes
  for each row execute function public.fn_trg_viagem_dev_exige_unesco();

-- a tela pergunta se a pessoa pode confirmar (mesma regra de antes + envio à UNESCO)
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
  if d.unesco_enviado_em is null then return jsonb_build_object('pode', false, 'falta_unesco', true); end if;
  return jsonb_build_object('pode', true, 'hash', fn_viagem_devolucao_hash(d.id));
end $$;

-- ── informar: comprovante trocado anula o envio; tarefa do financeiro com o passo novo ─
create or replace function public.fn_viagem_devolucao_informar(p_devolucao uuid, p_valor_brl numeric, p_dt date,
                                                              p_url text, p_nome text, p_sha256 text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  v_uid uuid := auth.uid();
  d     viagem_devolucoes%rowtype;
  p     viagem_protocolos%rowtype;
  v_nome text;
  v_path text;
  v_tar  uuid;
  v_novo boolean;
begin
  select * into d from viagem_devolucoes where id = p_devolucao for update;
  if d.id is null then raise exception 'DEVOLUCAO: devolução não encontrada.'; end if;
  select * into p from viagem_protocolos where id = d.protocolo_id;
  if v_uid is null or not fn_viagem_dev_pode_operar(p.id, v_uid) then
    raise exception 'SEM_PERMISSAO: informa a devolução o próprio viajante, quem pediu o protocolo ou a coordenação.';
  end if;
  if d.componente <> 'diaria' or d.status not in ('aguardando_devolucao','devolvido') then
    raise exception 'DEVOLUCAO: esta devolução não aceita comprovante agora (situação %).', d.status;
  end if;
  if coalesce(p_valor_brl, 0) <= 0 or p_valor_brl > d.valor_pago_brl + 0.005 then
    raise exception 'DEVOLUCAO: valor devolvido inválido (entre R$ 0,01 e %).', fn_viagem_dev_brl(d.valor_pago_brl);
  end if;
  if p_dt is null or p_dt > (now() at time zone 'America/Rio_Branco')::date then
    raise exception 'DEVOLUCAO: informe a data da devolução (não pode ser futura).';
  end if;
  if coalesce(p_sha256, '') !~ '^[0-9a-f]{64}$' then raise exception 'DEVOLUCAO: comprovante sem SHA-256.'; end if;
  v_path := substring(coalesce(p_url, '') from '/viagens-arquivos/(.+)$');
  if v_path is null or v_path not like 'devolucoes/' || d.protocolo_id || '/%'
     or not exists (select 1 from storage.objects o where o.bucket_id = 'viagens-arquivos' and o.name = v_path) then
    raise exception 'DEVOLUCAO: o comprovante não foi encontrado no armazenamento. Envie o arquivo de novo.';
  end if;

  -- comprovante (ou valor/data) diferente do que a UNESCO recebeu ⇒ precisa enviar de novo
  v_novo := d.unesco_enviado_em is not null
        and (p_sha256 is distinct from d.comprovante_sha256 or round(p_valor_brl, 2) is distinct from d.valor_informado_brl
             or p_dt is distinct from d.dt_devolucao);

  update viagem_devolucoes set status = 'devolvido', valor_informado_brl = round(p_valor_brl, 2), dt_devolucao = p_dt,
         comprovante_url = p_url, comprovante_nome = p_nome, comprovante_sha256 = p_sha256,
         informado_por = v_uid, informado_em = now(), atualizado_em = now(),
         unesco_enviado_em = case when v_novo then null else unesco_enviado_em end,
         unesco_enviado_por = case when v_novo then null else unesco_enviado_por end
   where id = d.id;

  perform fn_viagem_dev_fechar_tarefa(d.tarefa_viajante_id, 'concluida', v_uid,
    'Devolução informada: ' || fn_viagem_dev_brl(p_valor_brl) || ' em ' || to_char(p_dt, 'DD/MM/YYYY') || ' (comprovante anexado).');

  select nome into v_nome from viagem_viajantes where id = d.viajante_id;
  if d.tarefa_financeiro_id is null then
    v_tar := fn_viagem_dev_criar_tarefa(
      'Confirmar devolução de diárias — ' || p.numero || ' (' || v_nome || ')',
      v_nome || ' informou a devolução de ' || fn_viagem_dev_brl(p_valor_brl) || ' em ' || to_char(p_dt, 'DD/MM/YYYY')
        || ' para a conta da UNESCO (' || p.numero || '). 1) Confira o comprovante e clique em "Enviar à UNESCO" em Viagens › protocolo '
        || p.numero || '. 2) Quando a UNESCO confirmar o crédito e o câmbio, clique em "Confirmar" (pede a senha). O valor volta ao TDR da atividade.',
      (now() at time zone 'America/Rio_Branco')::date + 10, d.id, p.atividade_id, v_uid, fn_viagem_dev_confirmadores(p.id));
    update viagem_devolucoes set tarefa_financeiro_id = v_tar where id = d.id;
  elsif v_novo and exists (select 1 from tarefas t where t.id = d.tarefa_financeiro_id and t.status not in ('concluida','cancelada')) then
    insert into tarefa_comentarios (tarefa_id, autor_id, corpo, origem)
    values (d.tarefa_financeiro_id, v_uid,
      v_nome || ' trocou o comprovante de devolução das diárias (' || d.numero || ') depois do envio à UNESCO. '
      || 'Confira o novo comprovante e envie de novo à UNESCO antes de confirmar.', 'painel');
  end if;
  return jsonb_build_object('status', 'devolvido', 'reenviar_unesco', v_novo);
end $$;

-- ── permissões ───────────────────────────────────────────────────────────
revoke all on function public.fn_viagem_dev_unesco_bloqueio(uuid, uuid) from public, anon, authenticated;
grant execute on function public.fn_viagem_dev_unesco_bloqueio(uuid, uuid) to service_role;
revoke all on function public.fn_viagem_devolucao_pode_enviar_unesco(uuid) from public, anon;
grant execute on function public.fn_viagem_devolucao_pode_enviar_unesco(uuid) to authenticated;
revoke all on function public.fn_viagem_dev_unesco_reservar(uuid, uuid, int) from public, anon, authenticated;
grant execute on function public.fn_viagem_dev_unesco_reservar(uuid, uuid, int) to service_role;
revoke all on function public.fn_viagem_dev_unesco_registrar(uuid, uuid, boolean, int) from public, anon, authenticated;
grant execute on function public.fn_viagem_dev_unesco_registrar(uuid, uuid, boolean, int) to service_role;
revoke all on function public.fn_trg_viagem_dev_exige_unesco() from public, anon, authenticated;
revoke all on function public.fn_viagem_devolucao_pode_confirmar(uuid) from public, anon;
grant execute on function public.fn_viagem_devolucao_pode_confirmar(uuid) to authenticated;
revoke all on function public.fn_viagem_devolucao_informar(uuid, numeric, date, text, text, text) from public, anon;
grant execute on function public.fn_viagem_devolucao_informar(uuid, numeric, date, text, text, text) to authenticated;

notify pgrst, 'reload schema';

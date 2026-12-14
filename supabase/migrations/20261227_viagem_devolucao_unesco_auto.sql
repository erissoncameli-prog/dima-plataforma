-- ════════════════════════════════════════════════════════════════════════
-- Viagens: comprovante de devolução das diárias vai à UNESCO AUTOMATICAMENTE (14/12/2026)
-- Pedido do dono: "ao beneficiário cadastrar o comprovante, a UNESCO recebe um e-mail com o comprovante,
-- antes de finalizar o protocolo". Muda a regra 1 da 20261226_viagem_devolucao_unesco para as DIÁRIAS:
--   • comprovante gravado (fn_viagem_devolucao_informar) ⇒ a devolução fica pendente de envio automático;
--     a tela chama a Edge Function notificar-unesco-conclusao {acao:'drenar_devolucoes'} logo depois e o
--     cron viagem-devolucao-emails (a cada minuto, só com pendência) é a reserva.
--   • envio automático: sem pessoa (unesco_enviado_por NULL, unesco_enviado_auto = true), mesmo e-mail.
--   • até 5 tentativas (unesco_auto_tentativas, unesco_auto_erro); esgotou ⇒ o botão "Enviar à UNESCO" volta
--     a ser o caminho (financeiro/coordenação/super_admin fora do protocolo) e a tarefa do financeiro recebe aviso.
--   • comprovante trocado depois do envio ⇒ envio perde efeito e a nova versão sai sozinha de novo.
--   • passagem continua por botão (o viajante não anexa nada nela).
-- ════════════════════════════════════════════════════════════════════════

alter table public.viagem_devolucoes add column if not exists unesco_enviado_auto boolean not null default false;
alter table public.viagem_devolucoes add column if not exists unesco_auto_tentativas integer not null default 0;
alter table public.viagem_devolucoes add column if not exists unesco_auto_erro text;

comment on column public.viagem_devolucoes.unesco_enviado_auto is
  'O último envio à UNESCO foi automático (comprovante das diárias gravado pelo viajante), sem pessoa.';
comment on column public.viagem_devolucoes.unesco_auto_tentativas is
  'Tentativas do envio automático do comprovante à UNESCO (máximo 5; zera quando o comprovante é trocado).';
comment on column public.viagem_devolucoes.unesco_auto_erro is 'Último erro do envio automático à UNESCO.';

-- ── o que está esperando o envio automático ─────────────────────────────
create or replace function public.fn_viagem_dev_unesco_auto_pendentes()
returns setof uuid language sql stable security definer set search_path to 'public' as $$
  select d.id from viagem_devolucoes d
   where d.componente = 'diaria' and d.status = 'devolvido' and d.comprovante_url is not null
     and d.unesco_enviado_em is null and d.unesco_auto_tentativas < 5
     and (d.unesco_envio_trava_ate is null or d.unesco_envio_trava_ate <= now())
   order by d.informado_em nulls last
   limit 20
$$;

create or replace function public.fn_viagem_dev_unesco_auto_contar()
returns integer language sql stable security definer set search_path to 'public' as $$
  select count(*)::int from public.fn_viagem_dev_unesco_auto_pendentes()
$$;

-- ── reserva do envio automático (só service_role) ───────────────────────
create or replace function public.fn_viagem_dev_unesco_reservar_auto(p_devolucao uuid, p_segundos int default 300)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_ok uuid;
begin
  update viagem_devolucoes
     set unesco_envio_trava_ate = now() + make_interval(secs => greatest(p_segundos, 30)),
         unesco_auto_tentativas = unesco_auto_tentativas + 1
   where id = p_devolucao and componente = 'diaria' and status = 'devolvido' and comprovante_url is not null
     and unesco_enviado_em is null and unesco_auto_tentativas < 5
     and (unesco_envio_trava_ate is null or unesco_envio_trava_ate <= now())
  returning id into v_ok;
  if v_ok is null then
    raise exception 'ENVIO_EM_ANDAMENTO: esta devolução não está esperando o envio automático.';
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- ── falha do envio automático (só service_role) ─────────────────────────
create or replace function public.fn_viagem_dev_unesco_auto_falhou(p_devolucao uuid, p_erro text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare d viagem_devolucoes%rowtype; p viagem_protocolos%rowtype;
begin
  update viagem_devolucoes set unesco_auto_erro = left(coalesce(p_erro, 'erro desconhecido'), 500),
         unesco_envio_trava_ate = now() + interval '5 minutes'
   where id = p_devolucao returning * into d;
  if d.id is null then return jsonb_build_object('ok', false); end if;
  -- última tentativa: avisa o financeiro na tarefa
  if d.unesco_auto_tentativas >= 5 and d.tarefa_financeiro_id is not null and d.informado_por is not null
     and exists (select 1 from tarefas t where t.id = d.tarefa_financeiro_id and t.status not in ('concluida','cancelada')) then
    select * into p from viagem_protocolos where id = d.protocolo_id;
    insert into tarefa_comentarios (tarefa_id, autor_id, corpo, origem)
    values (d.tarefa_financeiro_id, d.informado_por,
      'A plataforma não conseguiu enviar sozinha o comprovante de devolução (' || d.numero || ') à UNESCO. '
      || 'Envie pelo botão "Enviar à UNESCO" em Viagens › protocolo ' || p.numero || '.', 'painel');
  end if;
  return jsonb_build_object('ok', true, 'tentativas', d.unesco_auto_tentativas);
end $$;

-- ── registro do envio: p_usuario NULL = envio automático ────────────────
create or replace function public.fn_viagem_dev_unesco_registrar(p_usuario uuid, p_devolucao uuid, p_enviado boolean,
                                                                 p_anexos int default 0)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare d viagem_devolucoes%rowtype; p viagem_protocolos%rowtype; v_nome text; v_quando text; v_autor uuid;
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
         unesco_enviado_auto = (p_usuario is null), unesco_auto_erro = null,
         unesco_envio_trava_ate = now() + interval '120 seconds', atualizado_em = now()
   where id = d.id;
  insert into viagem_notif_log (protocolo_id, evento, total_enviados, enviado_por)
  values (d.protocolo_id, case when p_usuario is null then 'devolucao_unesco_auto' else 'devolucao_unesco' end, 1, p_usuario);

  v_autor := coalesce(p_usuario, d.informado_por);
  if d.tarefa_financeiro_id is not null and v_autor is not null
     and exists (select 1 from tarefas t where t.id = d.tarefa_financeiro_id and t.status not in ('concluida','cancelada')) then
    select nome into v_nome from viagem_viajantes where id = d.viajante_id;
    v_quando := to_char(now() at time zone 'America/Rio_Branco', 'DD/MM/YYYY HH24:MI');
    insert into tarefa_comentarios (tarefa_id, autor_id, corpo, origem)
    values (d.tarefa_financeiro_id, v_autor,
      case when d.componente = 'diaria'
        then 'Comprovante de devolução das diárias (' || d.numero || ', ' || coalesce(v_nome, '') || ') enviado à UNESCO em '
             || v_quando || case when p_usuario is null then ' (envio automático da plataforma)' else '' end
             || '. Quando a UNESCO confirmar o crédito e o câmbio, confirme em Viagens › protocolo '
             || p.numero || ' › "Confirmar" (pede a senha).'
        else 'Pedido de reembolso da passagem (' || d.numero || ', ' || coalesce(v_nome, '') || ') enviado à UNESCO em '
             || v_quando || '. Quando a UNESCO/agência informar o resultado, registre em Viagens › protocolo '
             || p.numero || ' › "Confirmar" (pede a senha).'
      end, 'painel');
  end if;
  return jsonb_build_object('ok', true, 'registrado', true);
end $$;

-- ── o viajante grava o comprovante: envio automático liberado ───────────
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
  v_mudou boolean;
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

  -- comprovante (ou valor/data) diferente do que já existia
  v_mudou := p_sha256 is distinct from d.comprovante_sha256 or round(p_valor_brl, 2) is distinct from d.valor_informado_brl
             or p_dt is distinct from d.dt_devolucao;
  -- diferente do que a UNESCO recebeu ⇒ o envio perde efeito e o novo sai sozinho
  v_novo := d.unesco_enviado_em is not null and v_mudou;

  update viagem_devolucoes set status = 'devolvido', valor_informado_brl = round(p_valor_brl, 2), dt_devolucao = p_dt,
         comprovante_url = p_url, comprovante_nome = p_nome, comprovante_sha256 = p_sha256,
         informado_por = v_uid, informado_em = now(), atualizado_em = now(),
         unesco_enviado_em = case when v_novo then null else unesco_enviado_em end,
         unesco_enviado_por = case when v_novo then null else unesco_enviado_por end,
         unesco_enviado_auto = case when v_novo then false else unesco_enviado_auto end,
         unesco_auto_tentativas = case when v_mudou or d.status = 'aguardando_devolucao' then 0 else unesco_auto_tentativas end,
         unesco_auto_erro = case when v_mudou or d.status = 'aguardando_devolucao' then null else unesco_auto_erro end,
         unesco_envio_trava_ate = case when v_mudou or d.status = 'aguardando_devolucao' then null else unesco_envio_trava_ate end
   where id = d.id;

  perform fn_viagem_dev_fechar_tarefa(d.tarefa_viajante_id, 'concluida', v_uid,
    'Devolução informada: ' || fn_viagem_dev_brl(p_valor_brl) || ' em ' || to_char(p_dt, 'DD/MM/YYYY')
    || ' (comprovante anexado; a plataforma envia o comprovante à UNESCO).');

  select nome into v_nome from viagem_viajantes where id = d.viajante_id;
  if d.tarefa_financeiro_id is null then
    v_tar := fn_viagem_dev_criar_tarefa(
      'Confirmar devolução de diárias — ' || p.numero || ' (' || v_nome || ')',
      v_nome || ' informou a devolução de ' || fn_viagem_dev_brl(p_valor_brl) || ' em ' || to_char(p_dt, 'DD/MM/YYYY')
        || ' para a conta da UNESCO (' || p.numero || '). A plataforma envia o comprovante à UNESCO automaticamente, pedindo a '
        || 'confirmação do crédito e do câmbio. Quando a UNESCO responder, clique em "Confirmar" em Viagens › protocolo '
        || p.numero || ' (pede a senha). O valor volta ao TDR da atividade.',
      (now() at time zone 'America/Rio_Branco')::date + 10, d.id, p.atividade_id, v_uid, fn_viagem_dev_confirmadores(p.id));
    update viagem_devolucoes set tarefa_financeiro_id = v_tar where id = d.id;
  elsif v_novo and exists (select 1 from tarefas t where t.id = d.tarefa_financeiro_id and t.status not in ('concluida','cancelada')) then
    insert into tarefa_comentarios (tarefa_id, autor_id, corpo, origem)
    values (d.tarefa_financeiro_id, v_uid,
      v_nome || ' trocou o comprovante de devolução das diárias (' || d.numero || ') depois do envio à UNESCO. '
      || 'A plataforma envia o novo comprovante à UNESCO; confirme só com a resposta sobre ele.', 'painel');
  end if;
  return jsonb_build_object('status', 'devolvido', 'reenviar_unesco', v_novo, 'envio_automatico', true);
end $$;

-- ── permissões ───────────────────────────────────────────────────────────
revoke all on function public.fn_viagem_dev_unesco_auto_pendentes() from public, anon, authenticated;
grant execute on function public.fn_viagem_dev_unesco_auto_pendentes() to service_role;
revoke all on function public.fn_viagem_dev_unesco_auto_contar() from public, anon, authenticated;
grant execute on function public.fn_viagem_dev_unesco_auto_contar() to service_role;
revoke all on function public.fn_viagem_dev_unesco_reservar_auto(uuid, int) from public, anon, authenticated;
grant execute on function public.fn_viagem_dev_unesco_reservar_auto(uuid, int) to service_role;
revoke all on function public.fn_viagem_dev_unesco_auto_falhou(uuid, text) from public, anon, authenticated;
grant execute on function public.fn_viagem_dev_unesco_auto_falhou(uuid, text) to service_role;
revoke all on function public.fn_viagem_dev_unesco_registrar(uuid, uuid, boolean, int) from public, anon, authenticated;
grant execute on function public.fn_viagem_dev_unesco_registrar(uuid, uuid, boolean, int) to service_role;
revoke all on function public.fn_viagem_devolucao_informar(uuid, numeric, date, text, text, text) from public, anon;
grant execute on function public.fn_viagem_devolucao_informar(uuid, numeric, date, text, text, text) to authenticated;

-- ── rotina de reserva: a cada minuto, só com pendência ──────────────────
select cron.schedule('viagem-devolucao-emails', '* * * * *', $cron$
  select net.http_post(
    url := 'https://wfymnmlinonvdqfucjya.supabase.co/functions/v1/notificar-unesco-conclusao',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndmeW1ubWxpbm9udmRxZnVjanlhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQ3MzM1NzksImV4cCI6MjA5MDMwOTU3OX0.eC6T9VQ6OzF9mISEGy_pgbIbrOAnG4xp2z6WN-sCMt8'
    ),
    body := '{"acao":"drenar_devolucoes"}'::jsonb,
    timeout_milliseconds := 60000
  ) where public.fn_viagem_dev_unesco_auto_contar() > 0
$cron$);

notify pgrst, 'reload schema';

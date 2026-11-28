-- Fila de e-mails de tarefas criadas pelo sistema (28/11/2026; caso TR-084/TR-085).
--
-- As tarefas de devolução de viagem nascem dentro do banco (fn_viagem_dev_criar_tarefa), e a
-- Edge Function enviar-email-tarefa só era chamada pela tela depois de RPCs do painel. Resultado:
-- o responsável recebia só o sino, nunca o e-mail. Agora a tarefa criada pelo sistema entra em
-- tarefa_email_fila e o cron `tarefas-emails` (a cada minuto, só com pendência) chama
-- enviar-email-tarefa {acao:'drenar'}, que envia o que está na fila e marca enviado.
--
-- A chamada do cron usa a chave anon (como os outros crons de e-mail): ela só consegue mandar o
-- que o banco já pôs na fila. Tabela sem policy nem grant para cliente.

create table if not exists public.tarefa_email_fila (
  id            uuid primary key default gen_random_uuid(),
  tarefa_id     uuid not null references public.tarefas(id),
  evento        text not null default 'atribuicao',
  destinatarios uuid[],
  criado_em     timestamptz not null default now(),
  reservado_ate timestamptz,
  tentativas    int not null default 0,
  enviado_em    timestamptz,
  erro          text,
  resultado     jsonb
);
alter table public.tarefa_email_fila enable row level security;
revoke all on public.tarefa_email_fila from public, anon, authenticated;
grant select, insert, update on public.tarefa_email_fila to service_role;
create index if not exists tarefa_email_fila_pend_idx on public.tarefa_email_fila (criado_em)
  where enviado_em is null;
comment on table public.tarefa_email_fila is
  'E-mails de tarefas criadas pelo sistema (sem tela para chamar enviar-email-tarefa). Drenada pelo cron tarefas-emails.';

create or replace function public.fn_tarefa_email_enfileirar(p_tarefa uuid, p_evento text default 'atribuicao',
                                                             p_dest uuid[] default null)
returns void language sql security definer set search_path to 'public' as $$
  insert into public.tarefa_email_fila (tarefa_id, evento, destinatarios) values (p_tarefa, p_evento, p_dest)
$$;
revoke all on function public.fn_tarefa_email_enfileirar(uuid, text, uuid[]) from public, anon, authenticated;

-- reserva até p_lim itens (5 min); quem drena marca enviado ou devolve com erro. Até 5 tentativas.
create or replace function public.fn_tarefa_email_reservar(p_lim int default 20)
returns setof public.tarefa_email_fila language sql security definer set search_path to 'public' as $$
  update public.tarefa_email_fila f
     set reservado_ate = now() + interval '5 minutes', tentativas = f.tentativas + 1
   where f.id in (select id from public.tarefa_email_fila
                   where enviado_em is null and tentativas < 5
                     and (reservado_ate is null or reservado_ate < now())
                   order by criado_em limit p_lim for update skip locked)
  returning f.*
$$;
revoke all on function public.fn_tarefa_email_reservar(int) from public, anon, authenticated;
grant execute on function public.fn_tarefa_email_reservar(int) to service_role;

create or replace function public.fn_tarefa_email_pendentes()
returns int language sql stable security definer set search_path to 'public' as $$
  select count(*)::int from public.tarefa_email_fila
   where enviado_em is null and tentativas < 5 and (reservado_ate is null or reservado_ate < now())
$$;
revoke all on function public.fn_tarefa_email_pendentes() from public, anon, authenticated;

-- tarefas de devolução de viagem: além do sino, o e-mail de atribuição
create or replace function public.fn_viagem_dev_criar_tarefa(p_titulo text, p_desc text, p_prazo date,
                                                              p_dev uuid, p_atividade uuid, p_autor uuid,
                                                              p_resp uuid[])
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare v_id uuid; u uuid;
begin
  if p_resp is null or cardinality(p_resp) = 0 then return null; end if;
  insert into tarefas (titulo, descricao, prioridade, dt_inicio, dt_prazo, entidade_tipo, entidade_id,
                       atividade_id, criado_por, tipo)
  values (p_titulo, p_desc, 'alta', (now() at time zone 'America/Rio_Branco')::date, p_prazo,
          'viagem_devolucao', p_dev, p_atividade, p_autor, 'outras')
  returning id into v_id;
  foreach u in array p_resp loop
    insert into tarefa_participantes (tarefa_id, usuario_id, papel) values (v_id, u, 'responsavel')
      on conflict do nothing;
    insert into notificacoes (usuario_id, tipo, titulo, mensagem, lida, link, entidade_tipo, entidade_id)
    values (u, 'tarefa_atribuida', p_titulo, left(p_desc, 300), false, 'tarefas.html?tarefa=' || v_id, 'tarefas', v_id);
  end loop;
  perform public.fn_tarefa_email_enfileirar(v_id, 'atribuicao', null);
  return v_id;
end $$;

-- cron: a cada minuto, só chama a Edge Function se houver e-mail na fila
do $$
begin
  if exists (select 1 from cron.job where jobname = 'tarefas-emails') then
    perform cron.unschedule('tarefas-emails');
  end if;
  perform cron.schedule('tarefas-emails', '* * * * *', $c$
  select net.http_post(
    url := 'https://wfymnmlinonvdqfucjya.supabase.co/functions/v1/enviar-email-tarefa',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndmeW1ubWxpbm9udmRxZnVjanlhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQ3MzM1NzksImV4cCI6MjA5MDMwOTU3OX0.eC6T9VQ6OzF9mISEGy_pgbIbrOAnG4xp2z6WN-sCMt8'
    ),
    body := '{"acao":"drenar"}'::jsonb
  ) where public.fn_tarefa_email_pendentes() > 0$c$);
end $$;

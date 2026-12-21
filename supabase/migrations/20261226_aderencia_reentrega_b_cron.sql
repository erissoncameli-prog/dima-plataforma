-- Leitura automática da entrega (20261226_aderencia_reentrega): ligada depois de publicar a aderencia-produto nova.
-- ── Cron: a cada minuto, só chama a Edge Function quando há leitura na fila (uma chamada por item, até 3) ──
do $$
begin
  if exists (select 1 from cron.job where jobname = 'aderencia-leituras') then
    perform cron.unschedule('aderencia-leituras');
  end if;
  perform cron.schedule('aderencia-leituras', '* * * * *', $c$
  select net.http_post(
    url := 'https://wfymnmlinonvdqfucjya.supabase.co/functions/v1/aderencia-produto',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndmeW1ubWxpbm9udmRxZnVjanlhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQ3MzM1NzksImV4cCI6MjA5MDMwOTU3OX0.eC6T9VQ6OzF9mISEGy_pgbIbrOAnG4xp2z6WN-sCMt8'
    ),
    body := '{"acao":"calibrar"}'::jsonb,
    timeout_milliseconds := 60000
  ) from generate_series(1, public.fn_aderencia_rotina())$c$);
end $$;

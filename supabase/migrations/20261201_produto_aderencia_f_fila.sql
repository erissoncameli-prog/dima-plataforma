-- Fila do teste com o histórico: um item por chamada da Edge Function (limite de 2 s de CPU por chamada).
-- Item que ficou "processando" por mais de 5 minutos parou no meio (provável limite de CPU): vira erro, não é tentado de novo sem fim.
create or replace function public.fn_calibracao_pegar()
returns table (id uuid, tipo text, alvo_id uuid)
language plpgsql security definer set search_path = public as $$
begin
  update aderencia_calibracao_fila set situacao = 'erro', processado_em = now(),
         resultado = jsonb_build_object('erro', 'a leitura parou no meio (limite de processamento da função)')
   where situacao = 'processando' and iniciado_em < now() - interval '5 minutes';
  return query
  update aderencia_calibracao_fila f set situacao = 'processando', iniciado_em = now()
   where f.id = (select q.id from aderencia_calibracao_fila q where q.situacao = 'pendente'
                  order by case q.tipo when 'impressoes' then 0 when 'ficha' then 1 else 2 end, q.criado_em
                  limit 1 for update skip locked)
  returning f.id, f.tipo, f.alvo_id;
end $$;
revoke execute on function public.fn_calibracao_pegar() from public, anon, authenticated;
grant execute on function public.fn_calibracao_pegar() to service_role;
-- os 19 travados da 1a rodada voltam para a fila (a leitura agora e limitada a 60 paginas)
update aderencia_calibracao_fila set situacao = 'pendente', iniciado_em = null where situacao = 'processando';

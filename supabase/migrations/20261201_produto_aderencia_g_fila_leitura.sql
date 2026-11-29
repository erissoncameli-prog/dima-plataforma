-- Fila de leitura (ficha e parecer) — limites da Edge Function: 2 s de CPU e 150 s para responder.
-- "Montar com a IA" e "Ler a entrega" viram uma tarefa na fila (aderencia_calibracao_fila, que também guarda o teste
-- com o histórico), processada em segundo plano, um item por chamada. A tela acompanha por fn_aderencia_tarefa.
alter table public.aderencia_calibracao_fila add column if not exists calibracao boolean not null default true;
alter table public.aderencia_calibracao_fila add column if not exists solicitado_por uuid references public.usuarios(id);
alter table public.aderencia_calibracao_fila add column if not exists produto_id uuid;
alter table public.aderencia_calibracao_fila add column if not exists opcoes jsonb not null default '{}'::jsonb;

-- Próximo item da fila (linha inteira); travado há mais de 5 min vira erro
create or replace function public.fn_aderencia_fila_pegar()
returns setof public.aderencia_calibracao_fila
language plpgsql security definer set search_path = public as $$
begin
  update aderencia_calibracao_fila set situacao = 'erro', processado_em = now(),
         resultado = jsonb_build_object('erro', 'a leitura parou no meio (limite de processamento da função)')
   where situacao = 'processando' and iniciado_em < now() - interval '5 minutes';
  return query
  update aderencia_calibracao_fila f set situacao = 'processando', iniciado_em = now()
   where f.id = (select q.id from aderencia_calibracao_fila q where q.situacao = 'pendente'
                  order by case when q.calibracao then 1 else 0 end, case q.tipo when 'impressoes' then 0 when 'ficha' then 1 else 2 end, q.criado_em
                  limit 1 for update skip locked)
  returning f.*;
end $$;
revoke execute on function public.fn_aderencia_fila_pegar() from public, anon, authenticated;
grant execute on function public.fn_aderencia_fila_pegar() to service_role;

-- Situação de uma tarefa pedida pela própria pessoa (a tela acompanha "Montar com a IA" / "Ler a entrega")
create or replace function public.fn_aderencia_tarefa(p_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('situacao', f.situacao, 'tipo', f.tipo, 'resultado', f.resultado, 'criado_em', f.criado_em, 'processado_em', f.processado_em)
    from aderencia_calibracao_fila f
   where f.id = p_id and f.solicitado_por = auth.uid() and auth.uid() is not null
$$;
revoke execute on function public.fn_aderencia_tarefa(uuid) from public, anon;
grant execute on function public.fn_aderencia_tarefa(uuid) to authenticated;

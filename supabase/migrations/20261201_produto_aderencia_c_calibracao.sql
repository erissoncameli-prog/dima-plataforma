-- Teste com o histórico (camada 4): fila de fichas e pareceres de calibração.
-- Só quem tem acesso ao SQL (super_admin pelo SQL Editor) põe itens na fila; a Edge Function
-- aderencia-produto (acao 'calibrar', chamada pelo banco com a chave pública, como os "drenar")
-- só processa o que está na fila. Resultado: produto_fichas origem 'calibracao' e entrega_pareceres calibracao = true.
create table if not exists public.aderencia_calibracao_fila (
  id             uuid primary key default gen_random_uuid(),
  tipo           text not null check (tipo in ('ficha', 'parecer', 'impressoes')),
  alvo_id        uuid not null,
  situacao       text not null default 'pendente' check (situacao in ('pendente', 'processando', 'feito', 'erro')),
  resultado      jsonb,
  criado_em      timestamptz not null default now(),
  iniciado_em    timestamptz,
  processado_em  timestamptz
);
create index if not exists aderencia_calibracao_fila_sit on public.aderencia_calibracao_fila (situacao, criado_em);
alter table public.aderencia_calibracao_fila enable row level security;
revoke all on public.aderencia_calibracao_fila from public, anon, authenticated;

-- Pega o próximo item (fichas antes dos pareceres, porque o parecer usa a ficha); item travado há mais de 10 min volta
create or replace function public.fn_calibracao_pegar()
returns table (id uuid, tipo text, alvo_id uuid)
language sql security definer set search_path = public as $$
  update aderencia_calibracao_fila f set situacao = 'processando', iniciado_em = now()
   where f.id = (select q.id from aderencia_calibracao_fila q
                  where q.situacao = 'pendente' or (q.situacao = 'processando' and q.iniciado_em < now() - interval '10 minutes')
                  order by case q.tipo when 'impressoes' then 0 when 'ficha' then 1 else 2 end, q.criado_em
                  limit 1 for update skip locked)
  returning f.id, f.tipo, f.alvo_id
$$;
revoke execute on function public.fn_calibracao_pegar() from public, anon, authenticated;
grant execute on function public.fn_calibracao_pegar() to service_role;

create or replace function public.fn_calibracao_concluir(p_id uuid, p_ok boolean, p_resultado jsonb)
returns void language sql security definer set search_path = public as $$
  update aderencia_calibracao_fila set situacao = case when p_ok then 'feito' else 'erro' end, resultado = p_resultado, processado_em = now()
   where id = p_id
$$;
revoke execute on function public.fn_calibracao_concluir(uuid, boolean, jsonb) from public, anon, authenticated;
grant execute on function public.fn_calibracao_concluir(uuid, boolean, jsonb) to service_role;

create or replace function public.fn_calibracao_pendentes()
returns integer language sql stable security definer set search_path = public as $$
  select count(*)::int from aderencia_calibracao_fila where situacao in ('pendente', 'processando')
$$;
revoke execute on function public.fn_calibracao_pendentes() from public, anon, authenticated;

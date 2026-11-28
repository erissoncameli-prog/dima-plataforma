-- Mapa Interativo — etapa 6 (A9): preferências do mapa na conta
-- As escolhas do mapa (camadas ligadas, mapa de fundo, cores das UCs, estilo dos
-- assentamentos, meio físico, ZEE, legenda aberta, largura do painel do CAR)
-- ficavam só no aparelho. Agora uma cópia fica na conta e vale em qualquer
-- aparelho (js/mapa-preferencias.js). Só preferência de tela: nenhum dado do
-- projeto nem dado pessoal além de "de quem é".
-- Cada pessoa só lê, cria e altera a própria linha. Sem DELETE.

create table if not exists public.mapa_preferencias (
  usuario_id     uuid primary key references public.usuarios(id),
  dados          jsonb not null default '{}'::jsonb check (jsonb_typeof(dados) = 'object' and octet_length(dados::text) <= 100000),
  atualizado_em  timestamptz not null default now()
);
alter table public.mapa_preferencias enable row level security;
revoke all on public.mapa_preferencias from public, anon;
grant select, insert, update on public.mapa_preferencias to authenticated;
comment on table public.mapa_preferencias is
  'Preferências de tela do Mapa Interativo por pessoa (camadas, fundo, cores). Só a própria pessoa lê e grava. Etapa 6 da migração do Mapa das UCs.';

do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'mapa_preferencias' and policyname = 'mapa_pref_ler') then
    create policy mapa_pref_ler on public.mapa_preferencias for select to authenticated using (usuario_id = auth.uid());
  end if;
  if not exists (select 1 from pg_policies where tablename = 'mapa_preferencias' and policyname = 'mapa_pref_criar') then
    create policy mapa_pref_criar on public.mapa_preferencias for insert to authenticated with check (usuario_id = auth.uid());
  end if;
  if not exists (select 1 from pg_policies where tablename = 'mapa_preferencias' and policyname = 'mapa_pref_alterar') then
    create policy mapa_pref_alterar on public.mapa_preferencias for update to authenticated using (usuario_id = auth.uid()) with check (usuario_id = auth.uid());
  end if;
end $$;

-- atualizado_em é o do servidor (o aparelho compara com ele para saber se a conta tem algo mais novo)
create or replace function public.fn_mapa_pref_carimbo() returns trigger language plpgsql as $$
begin new.atualizado_em := now(); return new; end $$;
revoke execute on function public.fn_mapa_pref_carimbo() from public, anon, authenticated;
create or replace trigger trg_mapa_pref_carimbo before insert or update on public.mapa_preferencias
  for each row execute function public.fn_mapa_pref_carimbo();

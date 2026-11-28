-- Mapa Interativo — etapa 5: dados ambientais lidos do SIGUC (decisão E-1)
-- O DIMA não coleta DETER, focos, séries anuais, embargos nem ASV: lê da API do
-- SIGUC (Edge Function api-dados-ambientais, migration 369 do SIGUC), que exige
-- uma chave. A chave do DIMA:
--   • nasce AQUI, no banco do DIMA (aleatória, 256 bits), e fica em
--     integracao_chaves — sem policy nem grant: só service_role lê;
--   • o SIGUC guarda só o SHA-256 dela (api_externa_clientes.chave_hash);
--   • quem a usa é a Edge Function siguc-dados do DIMA, que só responde a
--     usuário ativo com o módulo Mapa. A tela nunca vê a chave.
-- Trocar a chave: atualizar `chave` aqui (nova aleatória) e o hash no SIGUC.

create table if not exists public.integracao_chaves (
  nome        text primary key,
  chave       text not null,
  criado_em   timestamptz not null default now(),
  observacao  text
);
alter table public.integracao_chaves enable row level security;
revoke all on public.integracao_chaves from public, anon, authenticated;
comment on table public.integracao_chaves is
  'Chaves que o DIMA usa para ler outros sistemas (ex.: siguc_api). Sem policy nem grant: só service_role (Edge Functions). Nunca expor à tela.';

insert into public.integracao_chaves (nome, chave, observacao)
values ('siguc_api', 'dima_siguc_' || encode(extensions.gen_random_bytes(32), 'hex'),
        'API de dados ambientais do SIGUC (api-dados-ambientais). O SIGUC guarda só o SHA-256.')
on conflict (nome) do nothing;

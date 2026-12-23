# Backup do banco DIMA — como subir na sua máquina

Backup do projeto Supabase **Projeto-SEMA-UNESCO** (`wfymnmlinonvdqfucjya`),
PostgreSQL 17, região `sa-east-1`. Gerado em **23/12/2026**.

> **Nome do banco**: o database chama-se `postgres` (padrão do Supabase — o que
> identifica o projeto é o host, não o nome do banco). No restore local ele é
> criado como `dima_local`.

## Arquivos

| Arquivo | Conteúdo | Tamanho | No Git? |
|---|---|---|---|
| `01_schema.sql` | Estrutura completa: 14 enums, 221 tabelas, 538 FKs, 121 UNIQUE, 338 CHECK, 538 índices, 22 sequences, 797 funções, 30 views, 262 triggers, 2 rules, 304 policies de RLS, grants, 106 comentários | 2,0 MB | ✅ sim |
| `02_dados.sql` | Dados — 24.855 linhas em 218 tabelas (TDRs, contratos, produtos, financeiro, razão orçamentário, viagens, tarefas, patrimônio, diagnóstico, pulso, presença, conferências, API, auditoria) | 27 MB | ❌ **não** |
| `03_geodados.sql` | `apa_demarcacoes` + `apa_demarcacoes_publico` (11 camadas GeoJSON cada) + `car_dados_locais` (53.594 imóveis) | 44 MB | ❌ **não** |
| `restaurar.sh` | Restaura em 3 passos e confere o resultado | — | ✅ |
| `docker-compose.yml` | Postgres 17 local na porta 5433 | — | ✅ |
| `dump_completo.sh` | Backup oficial com `pg_dump` (para a rotina) | — | ✅ |

**Total: 78.471 linhas, 221 tabelas.**

> ⚠️ **Os dois arquivos de dados não vão para o repositório, de propósito.**
> Contêm CPF, passaporte, dados bancários, e-mails e hash de senha temporária
> (`beneficiarios`, `beneficiario_dados_bancarios`, `fornecedor_dados_bancarios`,
> `fornecedores`, `viagem_viajantes`, `diag_fichas_identificacao`, `usuarios`,
> `usuario_senha_temporaria`, `usuario_senhas_historico`, `audit_log`).
> Commitar isso deixaria dado pessoal no histórico do Git de forma praticamente
> irreversível, num repositório que publica na Vercel — ver CLAUDE.md, seção
> *Privacidade e LGPD*. Guarde-os em disco seu; o `.gitignore` deste diretório
> já os bloqueia.

---

## Passo a passo

### 1. Coloque os arquivos na pasta

Baixe os arquivos, ponha todos numa pasta `backup/` e descompacte os dados:

```bash
cd backup
gunzip 02_dados.sql.gz 03_geodados.sql.gz
```

O `restaurar.sh` também aceita os arquivos ainda compactados — se preferir,
pule o `gunzip`.

### 2. Suba um Postgres local

**Opção A — Docker (recomendado: é a mesma versão da produção):**

```bash
docker compose up -d
docker compose ps        # espere ficar "healthy" (~10 s)
```

**Opção B — Postgres já instalado:** não precisa do Docker; só ajuste as
variáveis no passo 3. Precisa ser **PostgreSQL 13 ou superior** e ter o pacote
**contrib** (traz `pgcrypto` e `uuid-ossp`, obrigatórias).

### 3. Restaure

```bash
chmod +x restaurar.sh
./restaurar.sh
```

Com um Postgres próprio, na porta padrão:

```bash
PGHOST=localhost PGPORT=5432 PGUSER=postgres PGPASSWORD=suasenha ./restaurar.sh
```

O script recria o banco `dima_local`, roda os três arquivos na ordem certa e
imprime a conferência. Leva cerca de um minuto. No fim deve aparecer:

```
tabelas:  221
views:    30
funcoes:  797
policies: 304
triggers: 262
linhas:   78471
```

Se algum número divergir, algo falhou — rode de novo sem `-q` para ver o erro.

### 4. Conecte

```bash
PGPASSWORD=postgres psql -h localhost -p 5433 -U postgres -d dima_local
```

Teste rápido — tem de bater com a Visão Geral da plataforma:

```sql
SELECT codigo, orcamento_usd, comprometido_usd, saldo_livre_usd, status_saldo
FROM vw_saldo_atividade ORDER BY codigo;

SELECT * FROM vw_dashboard_kpis;
SELECT atividade_id, debito_usd, saldo_usd, remanejavel_usd FROM vw_orcamento_atividade;
```

### 5. (Opcional) Apontar o frontend para o banco local

O frontend fala com a API REST do Supabase, não direto com o Postgres. Para
usá-lo contra este banco é preciso uma stack Supabase local:

```bash
npm install -g supabase
supabase init && supabase start      # sobe Postgres + PostgREST + GoTrue
psql -h localhost -p 54322 -U postgres -d postgres -f 01_schema.sql
psql -h localhost -p 54322 -U postgres -d postgres -f 02_dados.sql
```

Depois troque `SUPABASE_URL` e `SUPABASE_ANON_KEY` em `js/config.js` pelos
valores que o `supabase start` imprime. **Não commite essa alteração.**

---

## Como este backup foi conferido

O restore foi executado num PostgreSQL limpo antes da entrega:

- **0 erros** nos três arquivos.
- Objetos idênticos à produção: 221 tabelas, 30 views, 797 funções, 304
  policies, 262 triggers, 538 índices, 14 enums, 538 FKs, 22 sequences.
- Assinatura de colunas (MD5 de tabela + colunas em ordem):
  `5f857ea877553fa950f116458421284a`.
- Contagem de todas as 221 tabelas, por hash: `d47cf2f131d383ceb1ce2e698b7c3005`
  — **sem nenhum desvio** (78.471 linhas de cada lado).
- Views de negócio com **o mesmo resultado** da produção:
  `vw_saldo_atividade` (`b72202bea322f33b92fe8e64541e1bd2`),
  `vw_dashboard_kpis` (`20/894475.00/1970648.14/4`),
  `vw_acervo_obras` (`209/146/130`),
  `vw_orcamento_atividade` (`a1be0f2971191fcd2afe7b0e29b02829`),
  `vw_matriz_progresso` (`c569b3832891d22c8ecda1a74efeda60`).
- Sequences conferidas uma a uma: as de coluna IDENTITY continuam de onde
  pararam (`api_acessos` max 125 → próximo 126; `contrato_coberturas` max 8 →
  próximo 10; `audit_log` max 10044 → próximo 10045).

---

## O que este backup NÃO tem

Itens inacessíveis pela API, que só vêm num `pg_dump` de verdade
(use o `dump_completo.sh`):

- **`auth.users` real** — senhas, sessões e identidades do GoTrue. O
  `01_schema.sql` cria um *stub* de `auth.users`/`auth.identities` e o
  `02_dados.sql` o popula com id e e-mail a partir de `public.usuarios` e das
  demais colunas que apontam para lá, só para as FKs fecharem. **Login não
  funciona neste banco local** — é um banco para consultar dados e testar SQL,
  não para autenticar.
- **`storage.objects` e `storage.buckets`** — há um stub vazio. As URLs seguem
  gravadas nas tabelas, mas os PDFs, fotos e áudios estão nos buckets do
  Supabase, não aqui.
- **Edge Functions, crons e secrets** — vivem em `supabase/functions/` e nas
  configurações do projeto, não no banco.
- **Extensões `pg_cron`, `pg_net`, `supabase_vault`, `pg_stat_statements`** —
  só existem no Supabase. O schema tenta criar e segue adiante com um aviso;
  nada do que a plataforma consulta depende delas.

## Decisões do restore (de propósito)

- **`SET session_replication_role = replica`** durante a carga: desliga
  triggers e checagem de FK. Sem isso, as triggers de negócio (razão
  orçamentário, lançamento financeiro, notificações, numeração, auditoria,
  tarefas) reescreveriam os dados durante o restore e o banco local sairia
  diferente da produção. O arquivo volta o modo para `origin` no fim.
- **`SET check_function_bodies = off`** e funções em três etapas: 779 antes das
  tabelas (algumas tabelas têm DEFAULT de coluna que chama função), 17 depois
  das tabelas (a assinatura usa o tipo-linha de uma tabela) e 1 depois das views
  (`fn_tdr_variacao_cambial`, cuja assinatura usa o tipo-linha de uma view).
- **`SET search_path = public, extensions`** antes das tabelas: no Supabase as
  extensões ficam no schema `extensions`, e sem isso os DEFAULT
  `uuid_generate_v4()` e `crypt()` não resolvem.
- **Views em ordem topológica** — 30 views em 3 níveis de dependência.
- **Colunas `GENERATED ... STORED`** (6, entre elas `contratos.saldo_brl`,
  `riscos.pontuacao`, `repositorio_links.busca_tsv`,
  `diag_questionarios.hash_sha256`) não aparecem nos `INSERT` — o Postgres as
  recalcula, como na produção.
- **`GENERATED ALWAYS AS IDENTITY`** (`api_acessos.id`,
  `contrato_coberturas.seq`, `tarefa_email_varreduras.id`): os `INSERT` usam
  `OVERRIDING SYSTEM VALUE` para preservar os valores originais, a sequence
  **não** é criada explicitamente (nasce com a tabela) e o `setval` final
  resolve o nome por `pg_get_serial_sequence`, porque o nome local pode diferir.
- **Papéis `anon`, `authenticated`, `service_role`, `authenticator`** são
  criados sem login, só para policies e grants poderem ser aplicados.
- **Rules de log imutável** (`tdr_acoes`) ficam por último, para não bloquear a
  carga.

## Backup de rotina

```bash
./dump_completo.sh
```

Precisa de `pg_dump` 17+ e da senha do banco (painel do Supabase → Project
Settings → Database). Leva também os schemas `auth` e `storage`.

O Supabase mantém backups automáticos diários no painel (Database → Backups),
mas com retenção limitada e restauráveis só para dentro do próprio Supabase.

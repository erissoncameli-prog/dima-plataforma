# Backup do banco DIMA — como subir na sua máquina

Backup do projeto Supabase **Projeto-SEMA-UNESCO** (`wfymnmlinonvdqfucjya`),
PostgreSQL 17, região `sa-east-1`. Gerado em **02/12/2026**.

> **Nome do banco**: o database chama-se `postgres` (padrão do Supabase — o que
> identifica o projeto é o host, não o nome do banco). No restore local ele é
> criado como `dima_local`.

## Arquivos

| Arquivo | Conteúdo | Tamanho | No Git? |
|---|---|---|---|
| `01_schema.sql` | Estrutura completa: 14 enums, 203 tabelas, 494 FKs, 112 UNIQUE, 303 CHECK, 491 índices, 19 sequences, 684 funções, 28 views, 232 triggers, 2 rules, 300 policies de RLS, grants, 82 comentários | 1,8 MB | ✅ sim |
| `02_dados.sql` | Dados — 18.398 linhas em 200 tabelas (TDRs, contratos, produtos, financeiro, razão orçamentário, viagens, tarefas, patrimônio, diagnóstico, pulso, API, auditoria) | 20 MB | ❌ **não** |
| `03_geodados.sql` | `apa_demarcacoes` + `apa_demarcacoes_publico` (11 camadas GeoJSON cada) + `car_dados_locais` (53.594 imóveis) | 44 MB | ❌ **não** |
| `restaurar.sh` | Restaura em 3 passos e confere o resultado | — | ✅ |
| `docker-compose.yml` | Postgres 17 local na porta 5433 | — | ✅ |
| `dump_completo.sh` | Backup oficial com `pg_dump` (para a rotina) | — | ✅ |

**Total: 72.014 linhas, 203 tabelas.**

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
tabelas:  203
views:    28
funcoes:  684
policies: 300
triggers: 232
linhas:   72014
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
- Objetos idênticos à produção: 203 tabelas, 28 views, 684 funções, 300
  policies, 232 triggers, 491 índices, 14 enums, 494 FKs, 19 sequences.
- Assinatura de colunas (MD5 de tabela + colunas em ordem):
  `399064ac8ff29f1eb698ba6bee0ec110`.
- Contagem de todas as 203 tabelas, por hash: `aae23771d5e58ec89771267077bfd478`
  — **sem nenhum desvio** (72.014 linhas de cada lado).
- Views de negócio com **o mesmo resultado** da produção:
  `vw_saldo_atividade` (`aedf8c54835bacab4873897d939e40de`),
  `vw_dashboard_kpis` (`28/1659500.00/1701339.92/6`),
  `vw_acervo_obras` (`203/105/97`),
  `vw_orcamento_atividade` (`c75fe098f76c453a47b3ca326f358aef`),
  `vw_matriz_progresso` (`83fd215117150dff25b83781f18ad88c`).
- Sequences conferidas uma a uma: as de coluna IDENTITY continuam de onde
  pararam (`api_acessos` max 44 → próximo 45; `contrato_coberturas` max 8 →
  próximo 9; `audit_log` max 8587 → próximo 8588).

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
- **`SET check_function_bodies = off`** e funções em duas etapas: 671 antes das
  tabelas (algumas tabelas têm DEFAULT de coluna que chama função) e 13 depois
  (a assinatura delas usa o tipo-linha de uma tabela).
- **`SET search_path = public, extensions`** antes das tabelas: no Supabase as
  extensões ficam no schema `extensions`, e sem isso os DEFAULT
  `uuid_generate_v4()` e `crypt()` não resolvem.
- **Views em ordem topológica** — 28 views em 3 níveis de dependência.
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

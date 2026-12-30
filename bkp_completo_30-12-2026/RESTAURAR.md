# DIMA · Backup final da virada — 30/12/2026

Cópia do banco do **Projeto-SEMA-UNESCO** (`wfymnmlinonvdqfucjya`, PostgreSQL 17)
tirada no dia da virada para o Supabase da SEMA, com as rotinas do cron
desligadas para que nada mudasse durante a exportação.

| | |
|---|---|
| Início da exportação | 30/12/2026, 09:31 (Acre) |
| Fim | 30/12/2026, 10:12 (Acre) |
| Tabelas | 221 |
| Linhas | 78.657 |
| Logins | 52 contas, 52 identidades |
| Rotinas desligadas | 18 (nenhuma apagada) |

## Arquivos

| Arquivo | O que é |
|---|---|
| `01_schema.sql` | Estrutura: 221 tabelas, 806 funções, 30 views, 262 triggers, 304 policies, 538 FKs, 538 índices, 14 enums, 22 sequências com o valor atual |
| `02_dados.sql.gz` | Dados de `public`, menos os geodados — 25.041 registros |
| `03_geodados.sql.gz` | `apa_demarcacoes` (11), `apa_demarcacoes_publico` (11), `car_dados_locais` (53.594) |
| `auth_usuarios_20261230_final.sql` | Logins: `auth.users` e `auth.identities` |
| `rotinas_antes.txt` | As 18 rotinas do cron como estavam antes de desligar |
| `rotinas_religar.sql` | Para religar as 18 depois da virada |
| `SHA256SUMS.txt` | Conferência dos arquivos |

> ⚠️ `02`, `03` e o arquivo de logins têm **dado pessoal** (CPF, dados
> bancários, e-mails) e **hash de senha**. Não versionar, não mandar por
> e-mail nem subir em Drive. Apagar depois de aplicar.
> O `.gitignore` desta pasta já bloqueia esses arquivos.

## Conferir antes de usar

```bash
sha256sum -c SHA256SUMS.txt
gzip -t 02_dados.sql.gz 03_geodados.sql.gz
```

## Subir numa máquina local (Postgres 16 ou 17)

```bash
createdb -U postgres dima_local
psql -U postgres -d dima_local -f 01_schema.sql
zcat 02_dados.sql.gz | psql -U postgres -d dima_local
zcat 03_geodados.sql.gz | psql -U postgres -d dima_local
```

O `01_schema.sql` cria sozinho os papéis do Supabase (`anon`,
`authenticated`, `service_role`) e os stubs de `auth` e `storage`, então
roda num Postgres comum. Os arquivos dos buckets (PDFs, fotos, áudios)
**não** vêm neste backup.

## Subir no Supabase da SEMA

Mesma ordem, pelo SQL Editor ou `psql` com a string de conexão do projeto.
Lá os schemas `auth` e `storage` já existem: os `CREATE ... IF NOT EXISTS`
do `01` não mexem neles.

Os logins vão **por último**, depois do `02`:

```bash
psql "<conexão do projeto>" -f auth_usuarios_20261230_final.sql
```

### Duas coisas para olhar

1. **Segunda chave de `auth.identities`.** Além da PK existe a UNIQUE
   `(provider_id, provider)`. O `ON CONFLICT (id)` não cobre essa: se no
   destino já houver identidade com o mesmo par e `id` diferente, o INSERT
   falha. Em destino vazio não acontece.
2. **22 das 52 contas estão com `banned_until` no futuro.** São os usuários
   desativados na plataforma (`usuarios.ativo = false` aciona
   `trg_usuario_ban`). A migração preserva isso — é o certo.

## Depois da virada

Religar as rotinas no projeto que ficar valendo:

```bash
psql "<conexão>" -f rotinas_religar.sql
```

Enquanto as 18 estiverem desligadas, não rodam: PTAX diária, filas de
e-mail (tarefas, presença, remanejamento, acesso, devolução de viagem),
retenções (diagnóstico, IA, origem de acesso), expurgo de arquivos,
prazos de licitação, digest de tarefas, prestação de contas, aderência,
rotina da API e o watch do Gmail.

## Como foi conferido

- `01_schema.sql` aplicado num Postgres limpo: **0 erros**.
- `02` e `03` carregados em seguida: **0 erros**; o banco restaurado ficou
  com **78.657 linhas em 221 tabelas**, igual à produção.
- Contagem comparada **tabela por tabela** com o `count(*)` da produção ao
  fim da exportação: **nenhuma diferença** nas 221.
- Arquivo de logins aplicado sobre o banco restaurado: **0 erros**,
  52 contas, 52 identidades, 22 banidas, 52 com hash.
- Views de negócio com MD5 idêntico ao da produção:
  `vw_saldo_atividade`, `vw_matriz_progresso`, `vw_orcamento_atividade`.
- O teste rodou em **PostgreSQL 16**, não 17: o host da chave de assinatura
  do repositório do PostgreSQL está bloqueado nesta sessão, então não deu
  para instalar o 17 aqui. Os arquivos foram gerados a partir do catálogo
  do próprio PostgreSQL 17 de produção.

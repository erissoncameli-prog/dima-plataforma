#!/usr/bin/env bash
# Testa a migração 20261230_tarefa_cobranca_de_quem_age num Postgres 16 LOCAL e descartável (não toca produção).
#   uso: supabase/tests/tarefas/rodar.sh
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
RAIZ="$(cd "$DIR/../../.." && pwd)"
BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
TMP="$(mktemp -d)"; chmod 755 "$TMP"; chown postgres "$TMP"
PORTA=54334
trap 'su postgres -c "$BIN/pg_ctl -D $TMP/data -m immediate stop" >/dev/null 2>&1 || true; rm -rf "$TMP"' EXIT
su postgres -c "$BIN/initdb -D $TMP/data -A trust -U postgres" >/dev/null
su postgres -c "$BIN/pg_ctl -D $TMP/data -o '-p $PORTA -k $TMP' -l $TMP/log -w start" >/dev/null
PSQL=(psql -h "$TMP" -p "$PORTA" -U postgres -d postgres -v ON_ERROR_STOP=1 -q -X)
"${PSQL[@]}" -f "$DIR/00_stub_cobranca.sql"
"${PSQL[@]}" -f "$RAIZ/supabase/migrations/20261230_tarefa_cobranca_de_quem_age.sql"
"${PSQL[@]}" -f "$RAIZ/supabase/migrations/20261230_tarefa_cobranca_de_quem_age.sql"   # reaplicar não quebra
"${PSQL[@]}" -f "$DIR/20_cobranca.sql"
echo "OK: supabase/tests/tarefas"

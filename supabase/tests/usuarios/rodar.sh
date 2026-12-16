#!/usr/bin/env bash
# Testa a migração 20261229_usuario_alterar_email num Postgres 16 LOCAL e descartável (não toca produção).
#   uso: supabase/tests/usuarios/rodar.sh
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
RAIZ="$(cd "$DIR/../../.." && pwd)"
BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
TMP="$(mktemp -d)"; chmod 755 "$TMP"; chown postgres "$TMP"
PORTA=54332
trap 'su postgres -c "$BIN/pg_ctl -D $TMP/data -m immediate stop" >/dev/null 2>&1 || true; rm -rf "$TMP"' EXIT
su postgres -c "$BIN/initdb -D $TMP/data -A trust -U postgres" >/dev/null
su postgres -c "$BIN/pg_ctl -D $TMP/data -o '-p $PORTA -k $TMP' -l $TMP/log -w start" >/dev/null
PSQL=(psql -h "$TMP" -p "$PORTA" -U postgres -d postgres -v ON_ERROR_STOP=1 -q -X)
"${PSQL[@]}" -f "$DIR/00_stub.sql"
"${PSQL[@]}" -f "$RAIZ/supabase/migrations/20261229_usuario_alterar_email.sql"
"${PSQL[@]}" -f "$RAIZ/supabase/migrations/20261229_usuario_alterar_email.sql"   # reaplicar não quebra
"${PSQL[@]}" -f "$DIR/10_alterar_email.sql"
echo "OK: supabase/tests/usuarios"

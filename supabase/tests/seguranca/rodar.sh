#!/usr/bin/env bash
# Testa as migrações 20261224_seg_senha_tentativa, 20261127_acessos_e_b_senha_comparacao e 20261225_seg_pedidos_por_origem num Postgres 16 LOCAL e descartável (não toca produção).
#   uso: supabase/tests/seguranca/rodar.sh
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
RAIZ="$(cd "$DIR/../../.." && pwd)"
BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
TMP="$(mktemp -d)"; chmod 755 "$TMP"; chown postgres "$TMP"
PORTA=54331
trap 'su postgres -c "$BIN/pg_ctl -D $TMP/data -m immediate stop" >/dev/null 2>&1 || true; rm -rf "$TMP"' EXIT
su postgres -c "$BIN/initdb -D $TMP/data -A trust -U postgres" >/dev/null
su postgres -c "$BIN/pg_ctl -D $TMP/data -o '-p $PORTA -k $TMP' -l $TMP/log -w start" >/dev/null
export PGOPTIONS="-c client_min_messages=notice"
PSQL=(psql -h "$TMP" -p "$PORTA" -U postgres -d postgres -v ON_ERROR_STOP=1 -q -X)
"${PSQL[@]}" -f "$DIR/00_stub.sql"
"${PSQL[@]}" -f "$RAIZ/supabase/migrations/20261224_seg_senha_tentativa.sql"
"${PSQL[@]}" -f "$DIR/10_senha_tentativa.sql"
bash "$DIR/20_concorrencia.sh" "${PSQL[@]}"
"${PSQL[@]}" -f "$RAIZ/supabase/migrations/20261127_acessos_e_b_senha_comparacao.sql"
"${PSQL[@]}" -f "$DIR/30_senha_ja_usada.sql"
"${PSQL[@]}" -f "$DIR/40_stub_origem.sql"
"${PSQL[@]}" -f "$RAIZ/supabase/migrations/20261225_seg_pedidos_por_origem.sql"
"${PSQL[@]}" -f "$RAIZ/supabase/migrations/20261225_seg_pedidos_por_origem.sql"   # reaplicar não quebra
"${PSQL[@]}" -f "$DIR/50_pedidos_origem.sql"
bash "$DIR/60_origem_concorrencia.sh" "${PSQL[@]}"
echo "OK: supabase/tests/seguranca"

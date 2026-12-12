#!/usr/bin/env bash
# 12. Tentativas ao mesmo tempo não furam o limite: 20 erradas em paralelo ⇒ só 5 gravadas.
set -euo pipefail
PSQL=("$@")
"${PSQL[@]}" -c "insert into auth.users values ('00000000-0000-0000-0000-0000000000ee','e@x', extensions.crypt('Certa123', extensions.gen_salt('bf', 6)), null)"
for i in $(seq 1 20); do
  "${PSQL[@]}" -c "select public.fn_senha_tentativa('00000000-0000-0000-0000-0000000000ee', 'errada$i', 'paralelo')" >/dev/null &
done
wait
n=$("${PSQL[@]}" -tA -c "select count(*) from public.rem_tentativas_senha where usuario_id = '00000000-0000-0000-0000-0000000000ee'")
if [ "$n" != "5" ]; then echo "FALHOU 12: $n tentativas gravadas (esperado 5)"; exit 1; fi
echo "concorrência ok (5 gravadas de 20 simultâneas)"

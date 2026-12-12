#!/usr/bin/env bash
# 12. Pedidos ao mesmo tempo da mesma origem não furam o limite: 30 em paralelo ⇒ só 10 aceitos.
set -euo pipefail
PSQL=("$@")
H=$(printf 'f%.0s' $(seq 1 64))
for i in $(seq 1 30); do
  "${PSQL[@]}" -c "select public.fn_acesso_origem_registrar('$H', 'cf', 'senha')" >/dev/null &
done
wait
n=$("${PSQL[@]}" -tA -c "select count(*) from public.acesso_pedidos_origem where origem_hash = '$H' and not recusado")
r=$("${PSQL[@]}" -tA -c "select count(*) from public.acesso_pedidos_origem where origem_hash = '$H' and recusado")
if [ "$n" != "10" ] || [ "$r" != "1" ]; then echo "FALHOU 12: $n aceitos e $r recusas gravadas (esperado 10 e 1)"; exit 1; fi
echo "concorrência por origem ok (10 aceitos de 30 simultâneos)"

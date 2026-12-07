#!/usr/bin/env bash
# Antes de "git commit": confere o carimbo de versão dos .js/.css nas páginas (scripts/carimbar-versao.js).
# Os arquivos carimbados ficam guardados no navegador por 1 ano (vercel.json): carimbo desatualizado
# deixaria as pessoas com o arquivo antigo. Desatualizado ⇒ barra o commit e diz o que rodar.
entrada="$(cat)"
echo "$entrada" | grep -q 'git[^"]*commit' || exit 0
cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0
command -v node >/dev/null 2>&1 || exit 0
if ! saida="$(node scripts/carimbar-versao.js --conferir 2>&1)"; then
  echo "$saida" >&2
  echo "Commit barrado: rode 'node scripts/carimbar-versao.js', dê git add nas páginas e repita o commit." >&2
  exit 2
fi
exit 0

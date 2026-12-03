#!/usr/bin/env bash
# Configura automáticamente GitHub Pages (modo GitHub Actions) y autoriza la rama
# de despliegue (por defecto `produccion`) en el entorno `github-pages`.
# Uso:
#   ./scripts/setup-pages.sh [OWNER/REPO] [RAMA]

set -euo pipefail

if [ "${1:-}" = "-h" ] || [ "${1:-}" = "--help" ]; then
  echo "Uso: $0 [OWNER/REPO] [RAMA=produccion]"
  echo "Ejemplo: $0 UPTPC/olimpiadas-programacion-juegos-2-herrera produccion"
  exit 0
fi

if ! command -v gh >/dev/null 2>&1; then
  echo "Error: se requiere GitHub CLI (gh). Instálalo desde https://cli.github.com/" >&2
  exit 1
fi

if ! gh auth status >/dev/null 2>&1; then
  echo "Error: ejecuta 'gh auth login' antes de usar este script." >&2
  exit 1
fi

detect_repo() {
  local url
  url=$(git remote get-url origin 2>/dev/null || true)
  if [ -z "$url" ]; then
    return 1
  fi
  echo "$url" | sed -E 's#^(https?://[^/]+/|ssh://[^/]+/|git@[^:]+:)##; s#\.git$##'
}

REPO="${1:-$(detect_repo || true)}"
BRANCH="${2:-produccion}"

if [ -z "$REPO" ] || [[ "$REPO" != */* ]]; then
  echo "Error: no se pudo detectar OWNER/REPO. Pásalo como primer argumento." >&2
  exit 1
fi

echo "Configurando GitHub Pages en $REPO (rama autorizada: $BRANCH)..."

if gh api "repos/$REPO/pages" >/dev/null 2>&1; then
  gh api -X PUT "repos/$REPO/pages" -f build_type=workflow >/dev/null
else
  gh api -X POST "repos/$REPO/pages" -f build_type=workflow >/dev/null
fi

gh api -X PUT "repos/$REPO/environments/github-pages" \
  --input - >/dev/null <<'JSON'
{
  "deployment_branch_policy": {
    "custom_branch_policies": true,
    "protected_branches": false
  }
}
JSON

EXISTING_POLICIES=$(gh api "repos/$REPO/environments/github-pages/deployment-branch-policies" --jq '.branch_policies[].name' 2>/dev/null || true)
if ! echo "$EXISTING_POLICIES" | grep -qx "$BRANCH"; then
  gh api -X POST "repos/$REPO/environments/github-pages/deployment-branch-policies" \
    -f name="$BRANCH" >/dev/null
fi

OWNER="${REPO%%/*}"
NAME="${REPO##*/}"
echo "Listo. GitHub Pages configurado para '$BRANCH'."
echo "URL esperada: https://${OWNER,,}.github.io/${NAME}/"

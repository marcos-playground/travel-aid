#!/usr/bin/env bash
# Run the checks for the parts of the repo this branch changes, compared with origin/main
# (override with CHECK_BASE), including uncommitted and untracked files.
#
#   scripts/check.sh          run the affected checks (pnpm check)
#   scripts/check.sh --all    run every check
#   scripts/check.sh --plan   print web=, api=, e2e= for CI instead of running anything
#
# Fails open: if the diff can't be computed, or a changed path isn't classified below,
# everything counts as affected. The e2e smoke test is not run here; use `pnpm e2e`.
set -euo pipefail
cd "$(dirname "$0")/.."

mode=run all=false
for arg in "$@"; do
  case $arg in
    --plan) mode=plan ;;
    --all) all=true ;;
    *) echo "unknown argument: $arg" >&2; exit 2 ;;
  esac
done

web=false api=false
if [ "$all" = true ]; then
  web=true api=true
elif ! base=$(git merge-base "${CHECK_BASE:-origin/main}" HEAD 2>/dev/null) ||
  ! changed=$( { git diff --name-only "$base" && git ls-files --others --exclude-standard; } 2>/dev/null); then
  echo "Could not diff against ${CHECK_BASE:-origin/main}; running everything." >&2
  web=true api=true
else
  while IFS= read -r path; do
    [ -n "$path" ] || continue
    case $path in
      apps/api/*) api=true ;;
      apps/web/* | packages/*) web=true ;;
      package.json | pnpm-lock.yaml | pnpm-workspace.yaml | .nvmrc) web=true ;;
      *.md | .claude/* | docs/* | .github/pull_request_template.md | .editorconfig) ;;
      *) web=true api=true ;; # CI, scripts, vercel.json and anything new: check everything.
    esac
  done <<< "$changed"
fi
e2e=false
if [ "$web" = true ] || [ "$api" = true ]; then e2e=true; fi

if [ "$mode" = plan ]; then
  printf 'web=%s\napi=%s\ne2e=%s\n' "$web" "$api" "$e2e"
  exit 0
fi

echo "Affected: web=$web api=$api"
if [ "$web" = true ]; then
  pnpm lint
  pnpm typecheck
  pnpm --filter @travel-aid/web test
fi
if [ "$api" = true ]; then
  (
    cd apps/api
    uv run ruff format --check .
    uv run ruff check .
    uv run mypy src tests
    uv run pytest
  )
  # The TypeScript client must match the API's OpenAPI schema.
  pnpm generate:api-client
  git diff --exit-code -- packages/api-client
fi
if [ "$e2e" = true ]; then
  echo "App code changed: run 'pnpm e2e' too if the change touches startup, the /api proxy, sessions or streaming."
fi

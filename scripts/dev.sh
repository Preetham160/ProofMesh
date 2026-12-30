#!/usr/bin/env bash
# Runs the API and the web app together. Ctrl+C stops both.
set -euo pipefail
cd "$(dirname "$0")/.."

API_PORT="${API_PORT:-8100}"
WEB_PORT="${WEB_PORT:-3000}"
export API_URL="http://127.0.0.1:${API_PORT}"
# The API and the web app share this token. A new one is made for each run unless you set
# one in the environment or in .env.
if [[ -z "${PROOFMESH_API_TOKEN:-}" && -f .env ]]; then
  PROOFMESH_API_TOKEN="$(sed -n 's/^PROOFMESH_API_TOKEN=//p' .env | head -1)"
fi
export PROOFMESH_API_TOKEN="${PROOFMESH_API_TOKEN:-$(python3 -I -c 'import secrets; print(secrets.token_hex(24))')}"

for port in "$API_PORT" "$WEB_PORT"; do
  if lsof -nP -iTCP:"$port" -sTCP:LISTEN >/dev/null 2>&1; then
    echo "Port $port is already in use. Set API_PORT or WEB_PORT to another one." >&2
    exit 1
  fi
done

# Migrates, then indexes the fictional demonstration pages.
(cd backend && .venv/bin/python -m app.seed)

pids=()
trap 'kill "${pids[@]}" 2>/dev/null || true; wait 2>/dev/null || true' EXIT
trap 'exit 130' INT TERM

(cd backend && exec .venv/bin/uvicorn app.main:create_app --factory --reload --host 127.0.0.1 --port "$API_PORT") &
pids+=($!)
(cd web && exec node_modules/.bin/next dev --hostname 127.0.0.1 --port "$WEB_PORT") &
pids+=($!)

wait

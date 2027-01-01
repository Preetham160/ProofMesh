#!/usr/bin/env bash
# Starts the public demo: the API on this machine only, the web app on the public port.
set -euo pipefail
cd "$(dirname "$0")/.."

export API_URL="http://127.0.0.1:8100"
export PROOFMESH_API_TOKEN="$(backend/.venv/bin/python -c 'import secrets; print(secrets.token_hex(24))')"
# Render sets RENDER_EXTERNAL_HOSTNAME; elsewhere, set PROOFMESH_PUBLIC_HOST yourself.
export PROOFMESH_PUBLIC_HOST="${PROOFMESH_PUBLIC_HOST:-${RENDER_EXTERNAL_HOSTNAME:-}}"
# Only the demonstration pages. Page reading is limited to a service that needs Produck,
# which this server does not have, so no visitor can make it fetch an address.
export PROOFMESH_FETCH_PROVIDERS=tavily
export PROOFMESH_REPORT_REPO=
export PRODUCK_BIN=/nonexistent/produck

(cd backend && .venv/bin/python -m app.seed)
(cd backend && exec .venv/bin/uvicorn app.main:create_app --factory --host 127.0.0.1 --port 8100) &
(cd web && exec node node_modules/next/dist/bin/next start --hostname 0.0.0.0 --port "${PORT:-10000}") &
wait -n  # if either stops, stop the container so the host restarts it
exit 1

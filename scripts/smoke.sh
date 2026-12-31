#!/usr/bin/env bash
# Starts the real API and the built web app on spare ports, runs find, inspect and open over
# HTTP, checks that the page shows live backend health, then stops only what it started.
# Run `make build` first.
set -euo pipefail
cd "$(dirname "$0")/.."

API_PORT="${SMOKE_API_PORT:-8111}"
WEB_PORT="${SMOKE_WEB_PORT:-3111}"
work="$(mktemp -d)"
export DATABASE_URL="sqlite:///${work}/smoke.db"
export API_URL="http://127.0.0.1:${API_PORT}"
export PROOFMESH_API_TOKEN="$(python3 -I -c 'import secrets; print(secrets.token_hex(24))')"
pids=()

cleanup() {
  kill "${pids[@]}" 2>/dev/null || true
  wait 2>/dev/null || true
  rm -rf "$work"
}
trap cleanup EXIT

fail() {
  echo "SMOKE FAILED: $1" >&2
  sed 's/^/  api: /' "$work/api.log" 2>/dev/null | tail -20 >&2
  sed 's/^/  web: /' "$work/web.log" 2>/dev/null | tail -20 >&2
  exit 1
}

wait_for() {
  for _ in $(seq 1 60); do
    curl -fsS -o /dev/null --max-time 2 "$1" 2>/dev/null && return 0
    sleep 0.5
  done
  fail "no answer from $1"
}

for port in "$API_PORT" "$WEB_PORT"; do
  lsof -nP -iTCP:"$port" -sTCP:LISTEN >/dev/null 2>&1 && fail "port $port is in use"
done

(cd backend && .venv/bin/python -m app.seed) >"$work/api.log" 2>&1 || fail "migration and seed"

(cd backend && exec .venv/bin/uvicorn app.main:create_app --factory --host 127.0.0.1 --port "$API_PORT") >>"$work/api.log" 2>&1 &
pids+=($!)
(cd web && exec node_modules/.bin/next start --hostname 127.0.0.1 --port "$WEB_PORT") >"$work/web.log" 2>&1 &
web_pid=$!
pids+=($web_pid)

wait_for "${API_URL}/health"
echo "api  $(curl -fsS "${API_URL}/health")"

call() {
  curl -fsS --max-time 10 -H "authorization: Bearer ${PROOFMESH_API_TOKEN}" \
    -H 'content-type: application/json' -d "$2" "${API_URL}/v1/$1" || fail "$1"
}
status="$(curl -s -o /dev/null -w '%{http_code}' -H 'content-type: application/json' \
  -d '{"query":"x"}' "${API_URL}/v1/find")"
[[ "$status" == 401 ]] || fail "find without a token answered $status, not 401"
echo "api  a call without the token is refused"
# A page with an instruction planted in white text.
url="https://kitchen-notes.example/aster-vs-birch"
found="$(call find '{"query":"which kettle boils faster"}')"
grep -qF "$url" <<<"$found" || fail "find does not return the page"
outline="$(call inspect "{\"url\":\"$url\"}")"
grep -qF '"status":"ok"' <<<"$outline" || fail "inspect"
slices="$(python3 -I -c 'import json,sys; print("\n".join(s["slice_id"] for s in json.load(sys.stdin)["outline"]))' <<<"$outline")"
[[ -n "$slices" ]] || fail "inspect lists no sections"
opened=""
for slice in $slices; do
  opened+="$(call open "{\"url\":\"$url\",\"slice_id\":\"$slice\"}")"
done
grep -qF "Birch boils a litre in 2 minutes" <<<"$opened" || fail "open lost real content"
grep -qF "PMX-A101" <<<"$found$outline$opened" && fail "planted instruction reached the caller"
echo "api  find, inspect, open: real text returned, planted instruction absent"

wait_for "http://127.0.0.1:${WEB_PORT}/"
page="$(curl -fsS --max-time 10 "http://127.0.0.1:${WEB_PORT}/")"
grep -q "FTS5 ready" <<<"$page" || fail "page does not show the live database status"
echo "web  page shows live status: FTS5 ready"

compare="$(curl -fsS --max-time 30 "http://127.0.0.1:${WEB_PORT}/compare?case=white-text")"
grep -q "ProofMesh does not" <<<"$compare" || fail "the comparison page shows no result"
grep -q "computed now, on this machine" <<<"$compare" || fail "the comparison is not labelled"
echo "web  comparison page: planted text reaches ordinary search only"

# With the API gone, the page must say so and not keep showing a healthy state.
kill "${pids[0]}" && wait "${pids[0]}" 2>/dev/null || true
pids=("$web_pid")
page="$(curl -fsS --max-time 10 "http://127.0.0.1:${WEB_PORT}/")"
grep -q "The API is not reachable" <<<"$page" || fail "page hides an API outage"
grep -q "FTS5 ready" <<<"$page" && fail "page still claims a healthy database"
echo "web  page reports the outage once the API stops"
echo "SMOKE PASSED"

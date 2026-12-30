#!/usr/bin/env bash
# Starts ProofMesh as an MCP server over stdio, for an agent to launch:
#   claude mcp add proofmesh -- "$PWD/scripts/mcp-server.sh"            # live web
#   claude mcp add proofmesh -- "$PWD/scripts/mcp-server.sh" --scope index   # offline
# Only protocol messages may go to stdout.
set -euo pipefail
cd "$(dirname "$0")/../backend"
exec .venv/bin/python -m app.mcp_server "$@"

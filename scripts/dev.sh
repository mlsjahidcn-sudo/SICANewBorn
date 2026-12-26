#!/bin/bash
set -Eeuo pipefail


PORT=5000
COZE_WORKSPACE_PATH="${COZE_WORKSPACE_PATH:-$(pwd)}"
DEPLOY_RUN_PORT="${DEPLOY_RUN_PORT:-${PORT}}"

# Kimi Work and other preview runners pass framework-style CLI flags.
# Translate them to the environment contract used by src/server.ts.
while [[ $# -gt 0 ]]; do
  case "$1" in
    --port)
      DEPLOY_RUN_PORT="$2"
      shift 2
      ;;
    --port=*)
      DEPLOY_RUN_PORT="${1#*=}"
      shift
      ;;
    --host|--hostname)
      HOSTNAME="$2"
      shift 2
      ;;
    --host=*|--hostname=*)
      HOSTNAME="${1#*=}"
      shift
      ;;
    *)
      shift
      ;;
  esac
done
export HOSTNAME


cd "${COZE_WORKSPACE_PATH}"

# Copy the pdf.js worker into public/ (admin document viewer).
# Also wired into `postinstall`; re-run here so `npm run dev` works
# on a clone where the install ran with --ignore-scripts.
node scripts/copy-pdf-worker.mjs

# Phase 93: `ss` is Linux-only — macOS dev machines don't have it.
# Prefer ss when present, fall back to lsof (macOS/both).
port_pids() {
    if command -v ss >/dev/null 2>&1; then
        ss -H -lntp 2>/dev/null | awk -v port="${DEPLOY_RUN_PORT}" '$4 ~ ":"port"$"' | grep -o 'pid=[0-9]*' | cut -d= -f2 | paste -sd' ' - || true
    elif command -v lsof >/dev/null 2>&1; then
        lsof -ti tcp:"${DEPLOY_RUN_PORT}" 2>/dev/null | paste -sd' ' - || true
    else
        echo ""
    fi
}

kill_port_if_listening() {
    local pids
    pids=$(port_pids)
    if [[ -z "${pids}" ]]; then
      echo "Port ${DEPLOY_RUN_PORT} is free."
      return
    fi
    echo "Port ${DEPLOY_RUN_PORT} in use by PIDs: ${pids} (SIGKILL)"
    echo "${pids}" | xargs -I {} kill -9 {}
    sleep 1
    pids=$(port_pids)
    if [[ -n "${pids}" ]]; then
      echo "Warning: port ${DEPLOY_RUN_PORT} still busy after SIGKILL, PIDs: ${pids}"
    else
      echo "Port ${DEPLOY_RUN_PORT} cleared."
    fi
}

echo "Clearing port ${DEPLOY_RUN_PORT} before start."
kill_port_if_listening
echo "Starting HTTP service on port ${DEPLOY_RUN_PORT} for dev..."

PORT=${DEPLOY_RUN_PORT} node node_modules/tsx/dist/cli.mjs watch src/server.ts

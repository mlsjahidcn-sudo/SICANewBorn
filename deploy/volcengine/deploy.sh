#!/usr/bin/env bash
# Build and restart SICA on a Volcengine ECS instance.
# Run as root after code and /opt/sica/app/.env are present:
#   sudo bash /opt/sica/app/deploy/volcengine/deploy.sh
set -euo pipefail

APP_NAME="sica"
APP_DIR="/opt/sica/app"
HEALTH_URL="http://127.0.0.1:5000/api/health"

if [[ "${EUID}" -ne 0 ]]; then
  echo "Please run this script with sudo/root." >&2
  exit 1
fi

if [[ ! -d "${APP_DIR}" ]]; then
  echo "Application directory does not exist: ${APP_DIR}" >&2
  exit 1
fi

if [[ ! -f "${APP_DIR}/.env" ]]; then
  echo "Missing ${APP_DIR}/.env. Create it from .env.example before building." >&2
  exit 1
fi

echo "==> Validating environment file permissions"
chown "${APP_NAME}:${APP_NAME}" "${APP_DIR}/.env"
chmod 600 "${APP_DIR}/.env"

echo "==> Ensuring application files are owned by ${APP_NAME}"
chown -R "${APP_NAME}:${APP_NAME}" "${APP_DIR}"

echo "==> Building application as ${APP_NAME}"
# The project build script intentionally runs:
#   npm ci --include=dev && next build --webpack && tsup src/server.ts
# NEXT_PUBLIC_* and build-time Supabase values must be present in .env.
runuser -u "${APP_NAME}" -- bash -lc "set -euo pipefail; cd '${APP_DIR}'; npm run build"

echo "==> Restarting systemd service"
systemctl restart sica.service

echo "==> Waiting for health check: ${HEALTH_URL}"
health_body="$(mktemp)"
trap 'rm -f "${health_body}"' EXIT

for attempt in $(seq 1 45); do
  http_code="$(curl -sS -o "${health_body}" -w '%{http_code}' "${HEALTH_URL}" || true)"
  if [[ "${http_code}" == "200" ]]; then
    echo "Health check passed on attempt ${attempt}."
    cat "${health_body}"
    echo
    systemctl --no-pager --full status sica.service | sed -n '1,12p'
    exit 0
  fi

  echo "Attempt ${attempt}/45: HTTP ${http_code}; waiting..."
  sleep 2
done

echo "Health check failed. Recent service logs:" >&2
journalctl -u sica.service -n 120 --no-pager >&2 || true
echo "Last health response:" >&2
cat "${health_body}" >&2 || true
exit 1

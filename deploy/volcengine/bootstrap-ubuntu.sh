#!/usr/bin/env bash
# Initial Volcengine ECS setup for SICA on Ubuntu 22.04/24.04.
# Run once as root: sudo bash deploy/volcengine/bootstrap-ubuntu.sh
set -euo pipefail

APP_NAME="sica"
APP_DIR="/opt/sica/app"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if [[ "${EUID}" -ne 0 ]]; then
  echo "Please run this script with sudo/root." >&2
  exit 1
fi

export DEBIAN_FRONTEND=noninteractive

echo "==> Installing system packages"
apt-get update
apt-get install -y --no-install-recommends \
  ca-certificates curl gnupg rsync nginx certbot python3-certbot-nginx

echo "==> Installing Node.js 22 LTS"
if ! command -v node >/dev/null 2>&1 || ! node -e 'const [major,minor]=process.versions.node.split(".").map(Number); process.exit(major > 20 || (major === 20 && minor >= 9) ? 0 : 1)'; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi
node --version
npm --version

echo "==> Creating application user and directories"
if ! id "${APP_NAME}" >/dev/null 2>&1; then
  useradd --system --create-home --home-dir "/home/${APP_NAME}" --shell /bin/bash "${APP_NAME}"
fi
install -d -o "${APP_NAME}" -g "${APP_NAME}" -m 750 "${APP_DIR}"

echo "==> Installing systemd service"
install -m 644 -o root -g root \
  "${SCRIPT_DIR}/sica.service" \
  "/etc/systemd/system/${APP_NAME}.service"
systemctl daemon-reload
systemctl enable "${APP_NAME}.service"

echo "==> Installing temporary IP-preview Nginx configuration"
install -m 644 -o root -g root \
  "${SCRIPT_DIR}/nginx-ip-preview.conf" \
  "/etc/nginx/sites-available/${APP_NAME}"
ln -sf "/etc/nginx/sites-available/${APP_NAME}" "/etc/nginx/sites-enabled/${APP_NAME}"
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl enable nginx
systemctl restart nginx

cat <<EOF

Bootstrap complete.

Next steps:
1. Upload/extract the application to ${APP_DIR}.
2. Create ${APP_DIR}/.env from .env.example and fill production values:
   sudo -u ${APP_NAME} nano ${APP_DIR}/.env
   chmod 600 ${APP_DIR}/.env
3. Build and start:
   sudo bash ${APP_DIR}/deploy/volcengine/deploy.sh
4. Open http://<server-ip>/api/health after the build succeeds.

The Node process binds to 127.0.0.1:5000 and is not exposed directly.
Allow only ports 22, 80, and 443 in the Volcengine security group.
EOF

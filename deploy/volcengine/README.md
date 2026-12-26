# SICA on Volcengine ECS

This deployment shape runs the project's custom Node server (`dist/server.js`)
on a persistent Ubuntu ECS instance. It is preferable to an edge/static host
because production starts in-process schedulers for email drip and counselling
reminders, and the app expects a long-lived Node process.

## Recommended first rollout

1. Use an overseas region such as **Singapore (`ap-southeast-1`)**.
2. Start with one **4 vCPU / 8 GB** ECS instance and an 80–100 GB ESSD system disk.
3. Put Nginx on port 80/443 and bind the Node server to `127.0.0.1:5000`.
4. Validate by public IP **before** changing `studyinchina.academy` DNS.
5. Keep the existing Hostinger deployment running until the new origin passes
   `/api/health`, login, application, upload, email, and booking checks.

The Volcengine account and Singapore region were visible through the CLI during
setup, but no ECS, VPC, security group, EIP, DNS, CDN, or paid resource has been
created by these files alone.

## Required server environment

Copy the existing production environment into `/opt/sica/app/.env`. Do not paste
secrets into chat. At minimum, the build/runtime needs:

- `NEXT_PUBLIC_SUPABASE_URL` or `COZE_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` or `COZE_SUPABASE_ANON_KEY`
- `COZE_SUPABASE_SERVICE_ROLE_KEY`
- `NEXT_PUBLIC_SITE_URL=https://studyinchina.academy`
- `RESEND_API_KEY`, `ADMIN_EMAIL`
- `ADMIN_INVITE_TOKEN`
- All production cron secrets if those endpoints are invoked externally
- `CATALOG_SEARCH_V2=true` when the live database has the search migration
- Proxy settings matching the actual edge topology

The systemd unit forces these safe runtime values even if the copied `.env`
contains different values:

```env
NODE_ENV=production
COZE_PROJECT_ENV=PROD
HOSTNAME=127.0.0.1
PORT=5000
```

### Proxy hops

The supplied Nginx configuration is one trusted reverse-proxy hop:

```env
TRUSTED_PROXY_HOPS=1
```

If Volcengine CDN/DCDN, an ALB, a WAF, or another proxy is added in front of
Nginx, the number of trusted appended `X-Forwarded-For` hops may need to increase.
If the platform overwrites a real-client header such as a CDN connecting IP, set
`TRUSTED_IP_HEADER` to that header name. Incorrect values make rate limiting use
the proxy IP for many visitors.

## Package and upload from Windows

From the project root:

```powershell
powershell -ExecutionPolicy Bypass -File .\deploy\volcengine\package-release.ps1
```

This creates `sica-volcengine-release.tar.gz` without `node_modules`, `.next`,
`dist`, Git metadata, or local `.env` files.

Upload it with `scp`:

```powershell
scp .\sica-volcengine-release.tar.gz ubuntu@<SERVER_IP>:/tmp/
```

## First server deployment

SSH into the ECS instance:

```bash
ssh ubuntu@<SERVER_IP>
```

Run the bootstrap script from a temporary extraction first, or extract the
release and run it from `/opt/sica/app`:

```bash
sudo mkdir -p /opt/sica/app
sudo tar -xzf /tmp/sica-volcengine-release.tar.gz -C /opt/sica/app
sudo bash /opt/sica/app/deploy/volcengine/bootstrap-ubuntu.sh

# Create or upload the real environment file, then restrict it:
sudo -u sica nano /opt/sica/app/.env
sudo chmod 600 /opt/sica/app/.env
sudo chown sica:sica /opt/sica/app/.env

# Build and restart:
sudo bash /opt/sica/app/deploy/volcengine/deploy.sh
```

The first build can take a long time because this project statically generates
thousands of pages and queries Supabase. The build script uses webpack and caps
build workers; do not switch it back to Turbopack without testing on the target
kernel/container environment.

## Verify

On the server:

```bash
curl -i http://127.0.0.1:5000/api/health
sudo systemctl status sica --no-pager
sudo journalctl -u sica -f
```

From outside, open:

```text
http://<SERVER_IP>/api/health
```

The health endpoint returns HTTP 503 if required Supabase configuration is
missing or the database probe fails.

The temporary Nginx IP-preview configuration adds `X-Robots-Tag: noindex` to avoid
indexing the raw origin. It does not issue TLS for the IP address.

## Domain and TLS cutover

Only after IP validation:

1. Lower the existing DNS TTL in advance.
2. Point `studyinchina.academy` and `www.studyinchina.academy` to the ECS EIP or
   load balancer.
3. Install a certificate:

   ```bash
   sudo certbot --nginx -d studyinchina.academy -d www.studyinchina.academy
   ```

4. Confirm the existing `www` → apex redirect still works. The redirect is also
   defined in `next.config.ts`.
5. Verify Resend sender domain, Supabase Auth redirect URLs, GA4, forms, file
   uploads, booking, and admin/student/partner login.
6. Keep Hostinger running until DNS propagation and logs are clean.

If a Volcengine CDN/DCDN or load balancer is enabled, update the security group so
origin traffic comes only from the trusted edge where possible, then revisit
`TRUSTED_PROXY_HOPS` / `TRUSTED_IP_HEADER`.

## Operations

```bash
sudo systemctl restart sica
sudo systemctl stop sica
sudo journalctl -u sica -n 200 --no-pager
sudo nginx -t && sudo systemctl reload nginx
```

Re-run `deploy.sh` after uploading a new release. It installs dependencies,
builds the Next app and server bundle, restarts systemd, and waits for health.

The custom server starts the in-process schedulers. Do not run multiple PM2/Node
instances against the same production database unless the schedulers are
externalized; otherwise scheduled emails/reminders may be duplicated.

# Self-host Fibra

Fibra runs on an Ubuntu or Debian server with Docker Compose. The web app, API,
and PostgreSQL run in containers. Host Nginx and Certbot terminate public
HTTP/HTTPS traffic.

Current stack: PostgreSQL 16 with PostGIS, Redis, the one-shot migration service, the
API, and the static web service. PostGIS stores ODP/customer geometry; Redis is a
fast reservation lock and TTL guard while PostgreSQL remains the source of truth.

## Before installing

1. Check out the Fibra project onto the server.
2. Point both the apex and `www` hostnames at the server with DNS A records.
   If either has an AAAA record, make sure IPv6 reaches this server too.
3. Allow inbound TCP ports 80 and 443 in the server firewall or cloud firewall.
4. No third-party auth service is required. Accounts and sessions are stored in
   the Fibra database.

The installer writes a project-local `.env` with mode `600` and generates the
PostgreSQL password. Do not commit that file.

## Install

From the project directory:

```bash
sudo bash ./install.sh
```

The installer:

- Installs Docker Engine/Compose if Docker is not present, plus host Nginx and
  Certbot.
- Prompts for the domain and certificate email.
- Generates a PostgreSQL password and stores settings in `.env`.
- Adds a dedicated Nginx site for the apex and `www` hostnames without replacing
  unrelated sites.
- Builds and starts the web, API, database, and migration containers.
- Requests a Let's Encrypt certificate for both hostnames and redirects HTTP to
  HTTPS.

Non-interactive:

```bash
sudo bash ./install.sh --domain fibra.example.com --email ops@example.com
```

Use `--skip-tls` only when HTTPS will be configured later. The site is then
available over HTTP until Certbot runs.

The installer's `--email` argument is for Let's Encrypt notices; it does not
create a Fibra user.

## First superadmin

```bash
sudo docker compose run --rm api \
  node /app/dist/seed-superadmin.mjs \
  --email admin@example.com \
  --username adminuser
```

Without `--password`, the command generates a password and prints it once. Save
it and sign in at `/sign-in`. To set a specific password, add
`--password 'a-long-password'`.

Running the same command for an existing email grants the superadmin role and,
when `--password` is supplied, replaces that account's password.

## Services and data

- Host Nginx proxies `/` to the web container and `/api/` to the API container.
- API and web ports bind only to host loopback (`127.0.0.1`).
- PostgreSQL is not exposed on the host; it is reachable only on the private
  Docker network.
- The installer chooses unused loopback ports for API and web so existing host
  services are not replaced.
- PostgreSQL data persists in the `fibra` Compose project's named volume.
- Versioned Drizzle migrations run before the API starts.
- Maps use Leaflet with OpenStreetMap raster tiles (`tile.openstreetmap.org`);
  browsers must reach that host. No map API key is required.

Current `.env` keys:

```dotenv
APP_DOMAIN=example.com
ADMIN_EMAIL=ops@example.com
POSTGRES_DB=fibra
POSTGRES_USER=fibra
POSTGRES_PASSWORD=<generated>
FIBRA_API_PORT=18080
FIBRA_WEB_PORT=18081
RESERVATION_TTL_HOURS=72
REQUIRE_WALLET=true
```

`REDIS_URL` is provided by Compose (`redis://redis:6379`); it is not stored in
`.env`. A user who reserves a port needs enough wallet balance for the first
month's MRC unless `REQUIRE_WALLET=false`.

Because the database image is now PostGIS-enabled, take a backup before the
first deployment that pulls the new image. The migration service creates the
PostGIS extension and ODP geometry trigger.

This creates a new, empty self-hosted database. It does **not** copy records or
accounts from another environment. Plan and verify any data/user migration
separately.

## Behind Cloudflare

If the domain is proxied by Cloudflare:

- The origin still needs a valid certificate. Let's Encrypt HTTP-01 works when
  Cloudflare forwards HTTP to the origin.
- Set Cloudflare SSL/TLS mode to **Full (strict)** after the origin certificate
  is installed.
- If HTTPS returns `523`, Cloudflare cannot reach the origin on 443. Verify
  Nginx is running and the certificate was deployed.
- Keep the DNS records for both apex and `www`.

## Certbot timeouts

If certificate issuance times out while IPv4 HTTPS access works, the host may be
preferring an unreachable IPv6 route to Let's Encrypt. Prefer IPv4 by adding
`precedence ::ffff:0:0/96 100` to `/etc/gai.conf`, then request both hostnames:

```bash
sudo certbot --nginx --redirect -d example.com -d www.example.com
```

Certbot installs a renewal timer. Confirm with:

```bash
systemctl list-timers --all | grep certbot
sudo certbot certificates
```

## Operate and update

```bash
sudo docker compose ps
sudo docker compose logs -f api
sudo docker compose up -d --build
```

After code changes, follow the repository delivery rule: typecheck/build,
commit, push `origin main`, then redeploy and verify:

```bash
curl -fsS https://example.com/api/healthz
```

Back up PostgreSQL before updates or maintenance:

```bash
sudo docker compose exec -T db sh -c \
  'pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB"' > "fibra-$(date +%F).sql"
```

Keep `.env` and backups outside public web roots and source control. The
installer leaves other Nginx sites alone and backs up its own generated site file
before replacing it.

## Troubleshooting

- **API not healthy:** `docker compose logs api`; check `DATABASE_URL` and the
  migration service exit status.
- **502 from Nginx:** API/web container is down or the loopback port changed.
  Check `.env` `FIBRA_API_PORT`/`FIBRA_WEB_PORT` and `nginx -t`.
- **Login immediately expires:** check whether the browser is using HTTP while
  the cookie is marked Secure, or whether Cloudflare is rewriting the scheme.
  Use HTTPS consistently.
- **Map tiles blank:** the browser cannot reach `tile.openstreetmap.org`; check
  network policy or provide a tile proxy.

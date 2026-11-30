# Self-host Fibra

Fibra can run on an Ubuntu or Debian server with Docker Compose. The web app,
API and PostgreSQL run in containers. Nginx and Certbot run on the host and
terminate public HTTP/HTTPS traffic.

## Before installing

1. Check out the Fibra project onto the server.
2. Point both the apex and `www` hostnames at the server with DNS A records.
   If either has an AAAA record, make sure IPv6 reaches this server too.
3. Allow inbound TCP ports 80 and 443 in the server firewall or cloud firewall.
4. No third-party auth service is required. Accounts and sessions are stored in
   the Fibra database.

## Install

From the project directory, run:

```bash
sudo bash ./install.sh
```

The installer:

- Installs Docker Engine/Compose if Docker is not present, plus host Nginx and
  Certbot.
- Prompts for the domain and certificate email.
- Generates a PostgreSQL password and stores settings in `.env`.
- Adds a dedicated Nginx site for the apex and `www` hostnames without
  replacing unrelated sites.
- Builds and starts the web, API, database and migration containers.
- Requests a Let's Encrypt certificate for both hostnames and redirects HTTP to
  HTTPS.

To provide the domain and email non-interactively:

```bash
sudo bash ./install.sh --domain fibra.example.com --email ops@example.com
```

Use `--skip-tls` only when you will configure HTTPS later. The site will then
be available over HTTP until you run Certbot.

The installer's `--email` argument is for Let's Encrypt certificate notices; it
does not create a Fibra user.

## First superadmin

After the containers are installed, create the initial platform administrator:

```bash
sudo docker compose run --rm api \
  node /app/dist/seed-superadmin.mjs \
  --email admin@example.com \
  --username adminuser
```

Replace the example values with the administrator's email and username. Without
`--password`, the command generates a password and prints it once; save it and
sign in at `/sign-in`. To choose a specific password instead, add
`--password 'a-long-password'`.

Running the same command for an existing email grants the superadmin role and,
when `--password` is supplied, replaces that account's password.

## Services and data

- Host Nginx proxies `/` to the web container and `/api/` to the API container.
- The API and web ports bind only to host loopback (`127.0.0.1`).
- PostgreSQL is not exposed on the host; it is reachable only on the private
  Docker network.
- The installer chooses unused loopback ports for the API and web containers,
  so existing host services on the default ports are not replaced.
- PostgreSQL data persists in the `fibra` Compose project's named volume.
- Versioned Drizzle migrations run before the API starts.
- Maps use Leaflet with OpenStreetMap raster tiles (`tile.openstreetmap.org`); browsers must be able to reach that host. No map API key is required.

This creates a new, empty self-hosted database. It does **not** copy records or
user accounts from an existing development database. Plan and verify any data
and user migration separately before switching production traffic.

The installer adds an IPv6 Nginx listener only when the server can bind IPv6.
If your DNS has an AAAA record, make sure IPv6 is enabled and routed to this
server; otherwise remove that AAAA record.

### Certbot timeouts

If certificate issuance times out while IPv4 HTTPS access works, the host may be
preferring an unreachable IPv6 route to Let's Encrypt. Prefer IPv4 by adding
`precedence ::ffff:0:0/96 100` to `/etc/gai.conf`, then request both hostnames:

```bash
sudo certbot --nginx --redirect -d example.com -d www.example.com
```

## Operate and update

```bash
sudo docker compose ps
sudo docker compose logs -f api
sudo docker compose up -d --build
```

Back up PostgreSQL before updates or server maintenance:

```bash
sudo docker compose exec -T db sh -c \
  'pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB"' > "fibra-$(date +%F).sql"
```

Keep `.env` and database backups outside public web roots and source control.
The installer leaves other Nginx sites alone and creates a backup if its own
generated site file already exists.

For codebase ownership, current features, and schema/API conventions, see
[project-guide.md](./project-guide.md).

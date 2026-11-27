# Self-host Fibra

Fibra can run on an Ubuntu or Debian server with Docker Compose. The web app,
API and PostgreSQL run in containers. Nginx and Certbot run on the host and
terminate public HTTP/HTTPS traffic.

## Before installing

1. Check out the Fibra project onto the server.
2. Point the domain's DNS A record to the server. If it has an AAAA record,
   make sure IPv6 reaches this server too.
3. Allow inbound TCP ports 80 and 443 in the server firewall or cloud firewall.
4. Create a **self-managed production Clerk application** and add the domain to
   its allowed origins/redirect URLs. Fibra's current Replit-managed Clerk
   tenant is not used by this installation.

The installer asks for the production Clerk publishable and secret keys on the
server. It saves them to a project-local `.env` file with mode `600`; it does
not print them or send them to Replit. Do not commit that file.

## Install

From the project directory, run:

```bash
sudo bash ./install.sh
```

The installer:

- Installs Docker Engine/Compose if Docker is not present, plus host Nginx and
  Certbot.
- Prompts for the domain, certificate email and your own production Clerk keys.
- Generates a PostgreSQL password and stores settings in `.env`.
- Adds a dedicated Nginx site without replacing unrelated sites.
- Builds and starts the web, API, database and migration containers.
- Requests a Let's Encrypt certificate and redirects HTTP to HTTPS.

To provide the domain and email non-interactively:

```bash
sudo bash ./install.sh --domain fibra.example.com --email ops@example.com
```

Use `--skip-tls` only when you will configure HTTPS later. The site will then
be available over HTTP until you run Certbot.

## Services and data

- Host Nginx proxies `/` to the web container and `/api/` to the API container.
- The API and web ports bind only to host loopback (`127.0.0.1`).
- PostgreSQL is not exposed on the host; it is reachable only on the private
  Docker network.
- The installer chooses unused loopback ports for the API and web containers,
  so existing host services on the default ports are not replaced.
- PostgreSQL data persists in the `fibra` Compose project's named volume.
- Versioned Drizzle migrations run before the API starts.

This creates a new, empty self-hosted database. It does **not** copy records or
user accounts from the Replit database/Clerk tenant. Plan and verify any data
and user migration separately before switching production traffic.

The installer adds an IPv6 Nginx listener only when the server can bind IPv6.
If your DNS has an AAAA record, make sure IPv6 is enabled and routed to this
server; otherwise remove that AAAA record.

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

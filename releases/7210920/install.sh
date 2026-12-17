#!/usr/bin/env bash
set -Eeuo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SCRIPT_PATH="${PROJECT_DIR}/$(basename "${BASH_SOURCE[0]}")"
ORIGINAL_ARGS=("$@")
DOMAIN_ARG=""
EMAIL_ARG=""
SKIP_TLS=0

usage() {
  cat <<'USAGE'
Install Fibra on an Ubuntu or Debian server.

Usage:
  sudo ./install.sh [--domain fibra.example.com] [--email admin@example.com] [--skip-tls]

The installer sets up Docker/Compose, host Nginx, a persistent PostgreSQL
volume, the Fibra containers, and optionally a Let's Encrypt certificate.
USAGE
}

while (($#)); do
  case "$1" in
    --domain)
      [[ $# -ge 2 ]] || { echo "--domain requires a value" >&2; exit 2; }
      DOMAIN_ARG="$2"
      shift 2
      ;;
    --email)
      [[ $# -ge 2 ]] || { echo "--email requires a value" >&2; exit 2; }
      EMAIL_ARG="$2"
      shift 2
      ;;
    --skip-tls)
      SKIP_TLS=1
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      usage >&2
      exit 2
      ;;
  esac
done

if [[ ${EUID} -ne 0 ]]; then
  if ! command -v sudo >/dev/null 2>&1; then
    echo "Run this installer as root (sudo is not installed)." >&2
    exit 1
  fi
  exec sudo bash "$SCRIPT_PATH" "${ORIGINAL_ARGS[@]}"
fi
COMPOSE_HELP="docker compose"
if [[ -n "${SUDO_USER:-}" ]]; then
  COMPOSE_HELP="sudo docker compose"
fi

log() { printf '\n==> %s\n' "$*"; }
fail() { printf 'Error: %s\n' "$*" >&2; exit 1; }

[[ -f "${PROJECT_DIR}/docker-compose.yml" ]] || fail "Run install.sh from the Fibra project checkout."
[[ -f "${PROJECT_DIR}/Dockerfile" ]] || fail "Dockerfile is missing from this checkout."
[[ -f "${PROJECT_DIR}/deploy/nginx/fibra.conf.template" ]] || fail "Nginx template is missing."

if [[ -r /etc/os-release ]]; then
  # shellcheck disable=SC1091
  source /etc/os-release
else
  fail "Cannot identify this operating system. Use Ubuntu or Debian."
fi
case "${ID:-}" in
  ubuntu|debian) ;;
  *) fail "This installer supports Ubuntu and Debian. Detected: ${PRETTY_NAME:-unknown}" ;;
esac

if ! command -v apt-get >/dev/null 2>&1; then
  fail "apt-get is required on the host."
fi

install_docker() {
  if ! command -v docker >/dev/null 2>&1; then
    log "Installing Docker Engine and the Compose plugin"
    apt-get update -qq
    apt-get install -y ca-certificates curl
    curl -fsSL https://get.docker.com -o /tmp/fibra-docker-install.sh
    sh /tmp/fibra-docker-install.sh
    rm -f /tmp/fibra-docker-install.sh
  fi

  command -v docker >/dev/null 2>&1 || fail "Docker installation did not complete."
  if ! docker compose version >/dev/null 2>&1; then
    apt-get update -qq
    if apt-cache show docker-compose-plugin >/dev/null 2>&1; then
      apt-get install -y docker-compose-plugin
    elif apt-cache show docker-compose-v2 >/dev/null 2>&1; then
      apt-get install -y docker-compose-v2
    else
      fail "Docker is installed but the Compose v2 plugin is unavailable from the configured apt repositories."
    fi
  fi
  docker compose version >/dev/null 2>&1 || fail "Docker Compose v2 is required."
  systemctl enable --now docker
}

install_host_packages() {
  log "Installing host Nginx and certificate tools"
  apt-get update -qq
  DEBIAN_FRONTEND=noninteractive apt-get install -y \
    ca-certificates curl openssl nginx certbot python3-certbot-nginx
  systemctl enable --now nginx
}

compose() {
  env \
    -u APP_DOMAIN \
    -u POSTGRES_DB \
    -u POSTGRES_USER \
    -u POSTGRES_PASSWORD \
    -u FIBRA_API_PORT \
    -u FIBRA_WEB_PORT \
    -u CLERK_PUBLISHABLE_KEY \
    -u CLERK_SECRET_KEY \
    -u EMAIL_SMTP_URL \
    -u EMAIL_FROM \
    docker compose "$@"
}

install_docker
install_host_packages

read_env() {
  local key="$1"
  [[ -f "${PROJECT_DIR}/.env" ]] || return 0
  sed -n "s/^${key}=//p" "${PROJECT_DIR}/.env" | tail -n 1
}

write_env() {
  local key="$1"
  local value="$2"
  local env_file="${PROJECT_DIR}/.env"
  if [[ -f "$env_file" ]]; then
    local temp_file
    temp_file="$(mktemp)"
    grep -v "^${key}=" "$env_file" > "$temp_file" || true
    printf '%s=%s\n' "$key" "$value" >> "$temp_file"
    cat "$temp_file" > "$env_file"
    rm -f "$temp_file"
  else
    printf '%s=%s\n' "$key" "$value" >> "$env_file"
  fi
}

port_in_use() {
  local port="$1"
  if command -v ss >/dev/null 2>&1; then
    ss -ltnH | grep -Eq ":${port}[[:space:]]"
  else
    timeout 1 bash -c "exec 3<>/dev/tcp/127.0.0.1/${port}" >/dev/null 2>&1
  fi
}

choose_port() {
  local port="$1"
  local skip="${2:-}"
  while ((port < 20000)); do
    if [[ "$port" != "$skip" ]] && ! port_in_use "$port"; then
      printf '%s' "$port"
      return 0
    fi
    ((port++))
  done
  return 1
}

prompt_value() {
  local label="$1"
  local current="$2"
  local value=""
  if [[ -n "$current" ]]; then
    read -r -p "${label} [${current}]: " value
    value="${value:-$current}"
  else
    read -r -p "${label}: " value
  fi
  printf '%s' "$value"
}

APP_DOMAIN="${DOMAIN_ARG:-$(read_env APP_DOMAIN)}"
[[ "$APP_DOMAIN" == "fibra.example.com" || "$APP_DOMAIN" == "example.com" ]] && APP_DOMAIN=""
if [[ -z "$APP_DOMAIN" ]]; then
  APP_DOMAIN="$(prompt_value "Public domain (DNS must point to this server)" "")"
elif [[ -n "$DOMAIN_ARG" ]]; then
  :
else
  APP_DOMAIN="$(prompt_value "Public domain (DNS must point to this server)" "$APP_DOMAIN")"
fi
[[ "$APP_DOMAIN" =~ ^([A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,}$ ]] || fail "Enter a hostname such as fibra.example.com (no scheme, path, or port)."

ADMIN_EMAIL="${EMAIL_ARG:-$(read_env ADMIN_EMAIL)}"
if [[ -z "$ADMIN_EMAIL" ]]; then
  ADMIN_EMAIL="$(prompt_value "Email for Let's Encrypt certificate notices" "")"
elif [[ -n "$EMAIL_ARG" ]]; then
  :
else
  ADMIN_EMAIL="$(prompt_value "Email for Let's Encrypt certificate notices" "$ADMIN_EMAIL")"
fi
[[ "$ADMIN_EMAIL" == *@*.* ]] || fail "Enter a valid email address."

if [[ ! -f "${PROJECT_DIR}/.env" ]]; then
  umask 077
  : > "${PROJECT_DIR}/.env"
fi
chmod 600 "${PROJECT_DIR}/.env"

POSTGRES_DB="$(read_env POSTGRES_DB)"
POSTGRES_USER="$(read_env POSTGRES_USER)"
POSTGRES_PASSWORD="$(read_env POSTGRES_PASSWORD)"
POSTGRES_DB="${POSTGRES_DB:-fibra}"
POSTGRES_USER="${POSTGRES_USER:-fibra}"
if [[ -z "$POSTGRES_PASSWORD" || "$POSTGRES_PASSWORD" == "replace-with-a-long-random-value" ]]; then
  POSTGRES_PASSWORD="$(openssl rand -hex 32)"
fi

FIBRA_API_PORT="$(read_env FIBRA_API_PORT)"
FIBRA_WEB_PORT="$(read_env FIBRA_WEB_PORT)"
EXISTING_DOMAIN="$(read_env APP_DOMAIN)"
if [[ -z "$FIBRA_API_PORT" || -z "$FIBRA_WEB_PORT" || "$EXISTING_DOMAIN" == "fibra.example.com" || "$EXISTING_DOMAIN" == "example.com" ]]; then
  FIBRA_API_PORT="$(choose_port 18080)" || fail "No free loopback port found for the API."
  FIBRA_WEB_PORT="$(choose_port 18081 "$FIBRA_API_PORT")" || fail "No free loopback port found for the web app."
fi
[[ "$FIBRA_API_PORT" =~ ^[0-9]+$ && "$FIBRA_API_PORT" -ge 1024 && "$FIBRA_API_PORT" -le 65535 ]] || fail "FIBRA_API_PORT must be between 1024 and 65535."
[[ "$FIBRA_WEB_PORT" =~ ^[0-9]+$ && "$FIBRA_WEB_PORT" -ge 1024 && "$FIBRA_WEB_PORT" -le 65535 ]] || fail "FIBRA_WEB_PORT must be between 1024 and 65535."

CLERK_PUBLISHABLE_KEY="$(read_env CLERK_PUBLISHABLE_KEY)"
if [[ ! "$CLERK_PUBLISHABLE_KEY" =~ ^pk_live_[A-Za-z0-9_=-]+$ || "$CLERK_PUBLISHABLE_KEY" == *replace* ]]; then
  read -r -s -p "Your own production Clerk publishable key (pk_live_...): " CLERK_PUBLISHABLE_KEY
  printf '\n'
fi
[[ "$CLERK_PUBLISHABLE_KEY" =~ ^pk_live_[A-Za-z0-9_=-]+$ ]] || fail "A production Clerk publishable key is required. Use a self-managed Clerk account, not Replit-managed auth."

CLERK_SECRET_KEY="$(read_env CLERK_SECRET_KEY)"
if [[ ! "$CLERK_SECRET_KEY" =~ ^sk_live_[A-Za-z0-9_=-]+$ || "$CLERK_SECRET_KEY" == *replace* ]]; then
  read -r -s -p "Your own production Clerk secret key (sk_live_...): " CLERK_SECRET_KEY
  printf '\n'
fi
[[ "$CLERK_SECRET_KEY" =~ ^sk_live_[A-Za-z0-9_=-]+$ ]] || fail "A production Clerk secret key is required. Use a self-managed Clerk account, not Replit-managed auth."

EMAIL_SMTP_URL="$(read_env EMAIL_SMTP_URL)"
EMAIL_FROM="$(read_env EMAIL_FROM)"
if [[ -z "$EMAIL_SMTP_URL" ]]; then
  read -r -s -p "Optional SMTP URL (URL-encode credentials; blank disables email): " EMAIL_SMTP_URL
  printf '\n'
fi
if [[ -n "$EMAIL_SMTP_URL" && -z "$EMAIL_FROM" ]]; then
  EMAIL_FROM="$(prompt_value "Verified sender email address" "")"
fi
if [[ -n "$EMAIL_SMTP_URL" ]]; then
  [[ "$EMAIL_SMTP_URL" =~ ^smtps?:// ]] || fail "EMAIL_SMTP_URL must start with smtp:// or smtps://."
  [[ ! "$EMAIL_SMTP_URL" =~ [[:space:]] ]] || fail "EMAIL_SMTP_URL must not contain spaces or newlines."
  [[ "$EMAIL_FROM" =~ ^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$ ]] || fail "Provide a valid EMAIL_FROM address when SMTP is enabled."
fi

write_env APP_DOMAIN "$APP_DOMAIN"
write_env ADMIN_EMAIL "$ADMIN_EMAIL"
write_env POSTGRES_DB "$POSTGRES_DB"
write_env POSTGRES_USER "$POSTGRES_USER"
write_env POSTGRES_PASSWORD "$POSTGRES_PASSWORD"
write_env FIBRA_API_PORT "$FIBRA_API_PORT"
write_env FIBRA_WEB_PORT "$FIBRA_WEB_PORT"
write_env CLERK_PUBLISHABLE_KEY "$CLERK_PUBLISHABLE_KEY"
write_env CLERK_SECRET_KEY "$CLERK_SECRET_KEY"
write_env EMAIL_SMTP_URL "$EMAIL_SMTP_URL"
write_env EMAIL_FROM "$EMAIL_FROM"

log "Validating Docker Compose configuration"
cd "$PROJECT_DIR"
compose config --quiet

SITE_BASENAME="fibra-${APP_DOMAIN}"
SITE_FILE="/etc/nginx/sites-available/${SITE_BASENAME}.conf"
SITE_LINK="/etc/nginx/sites-enabled/${SITE_BASENAME}.conf"
if [[ -L "$SITE_LINK" && "$(readlink -f "$SITE_LINK")" != "$SITE_FILE" ]]; then
  fail "Nginx site link ${SITE_LINK} points to another configuration. Resolve it before installing."
fi
if [[ -e "$SITE_FILE" ]] && ! grep -q "Managed by Fibra self-host installer" "$SITE_FILE"; then
  cp -a "$SITE_FILE" "${SITE_FILE}.backup.$(date +%Y%m%d%H%M%S)"
fi

for nginx_dir in /etc/nginx/sites-enabled /etc/nginx/conf.d; do
  [[ -d "$nginx_dir" ]] || continue
  while IFS= read -r -d '' candidate; do
    [[ "$candidate" == "$SITE_LINK" ]] && continue
    if grep -Fq "$APP_DOMAIN" "$candidate"; then
      fail "Nginx already references ${APP_DOMAIN} in ${candidate}. Resolve the existing site before rerunning."
    fi
  done < <(find "$nginx_dir" -maxdepth 1 \( -type f -o -type l \) -print0)
done

log "Installing the host Nginx reverse-proxy site"
IPV6_LISTEN=""
if python3 -c 'import socket; sock = socket.socket(socket.AF_INET6); sock.bind(("::", 0)); sock.close()' >/dev/null 2>&1; then
  IPV6_LISTEN="listen [::]:80;"
fi
{
  printf '# Managed by Fibra self-host installer. Edit with care.\n'
  sed \
    -e "s/__FIBRA_DOMAIN__/${APP_DOMAIN}/g" \
    -e "s/__FIBRA_API_PORT__/${FIBRA_API_PORT}/g" \
    -e "s/__FIBRA_WEB_PORT__/${FIBRA_WEB_PORT}/g" \
    -e "s|__FIBRA_IPV6_LISTEN__|${IPV6_LISTEN}|g" \
    "${PROJECT_DIR}/deploy/nginx/fibra.conf.template"
} > "$SITE_FILE"
ln -sfn "$SITE_FILE" "$SITE_LINK"
nginx -t
systemctl reload nginx

log "Building and starting Fibra containers"
compose up --build --detach --wait

if [[ "$SKIP_TLS" -eq 0 ]]; then
  log "Requesting a Let's Encrypt certificate"
  certbot --nginx --non-interactive --agree-tos --redirect \
    --email "$ADMIN_EMAIL" -d "$APP_DOMAIN"
fi

log "Checking the API health endpoint"
curl --fail --silent --show-error "http://127.0.0.1:${FIBRA_API_PORT}/api/healthz"
printf '\n'

if [[ "$SKIP_TLS" -eq 1 ]]; then
  SITE_URL="http://${APP_DOMAIN}"
else
  SITE_URL="https://${APP_DOMAIN}"
fi

cat <<SUMMARY

Fibra is installed.
  Site: ${SITE_URL}
  Compose directory: ${PROJECT_DIR}
  Environment file: ${PROJECT_DIR}/.env (permissions: 600)
  PostgreSQL data: Docker volume fibra_fibra-postgres

Useful commands:
  cd "${PROJECT_DIR}"
  ${COMPOSE_HELP} ps
  ${COMPOSE_HELP} logs -f api
  ${COMPOSE_HELP} up -d --build

Create the first Fibra superadmin (using the production Clerk keys in .env):
  ${COMPOSE_HELP} run --rm api node /app/dist/seed-superadmin.mjs --email YOUR_EMAIL --username YOUR_USERNAME
  Verify the account's email, then run the same command again to grant superadmin access.
SUMMARY

if [[ "$SKIP_TLS" -eq 1 ]]; then
  printf '\nTLS was skipped. Point DNS to this server, open ports 80/443, then run:\n'
  printf '  sudo certbot --nginx --redirect -m %q -d %q\n' "$ADMIN_EMAIL" "$APP_DOMAIN"
fi

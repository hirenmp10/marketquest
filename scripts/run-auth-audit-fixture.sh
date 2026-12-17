#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
fixture_dir=$(mktemp -d)
fixture_net="marketquest-auth-audit-$RANDOM"
fixture_pg="$fixture_net-pg"
fixture_mail="$fixture_net-mail"
fixture_auth="$fixture_net-auth"
containers=()
children=()
cleanup() {
  for pid in "${children[@]}"; do kill "$pid" 2>/dev/null || true; done
  for id in "${containers[@]}"; do docker rm -f "$id" >/dev/null 2>&1 || true; done
  docker network rm "$fixture_net" >/dev/null 2>&1 || true
  rm -rf "$fixture_dir"
}
trap cleanup EXIT

openssl req -x509 -newkey rsa:2048 -nodes -days 1 \
  -subj '/CN=MarketQuest loopback fixture' \
  -addext 'subjectAltName=DNS:localhost,IP:127.0.0.1' \
  -keyout "$fixture_dir/key.pem" -out "$fixture_dir/cert.pem" >/dev/null 2>&1

docker network create "$fixture_net" >/dev/null
containers+=("$(docker run -d --rm --name "$fixture_pg" --network "$fixture_net" \
  -p 127.0.0.1:3194:5432 -e POSTGRES_DB=marketquest_audit \
  -e POSTGRES_PASSWORD=mq-fixture-local-pg postgres:17-alpine)")
containers+=("$(docker run -d --rm --name "$fixture_mail" --network "$fixture_net" \
  -p 127.0.0.1:3197:8025 axllent/mailpit:v1.27.8)")
for attempt in $(seq 1 25); do
  if docker exec "$fixture_pg" pg_isready -q -h 127.0.0.1 -U postgres -d marketquest_audit; then break; fi
  sleep 1
done
docker exec "$fixture_pg" pg_isready -h 127.0.0.1 -U postgres -d marketquest_audit >/dev/null
docker cp "$fixture_dir/cert.pem" "$fixture_pg:/tmp/fixture.crt"
docker cp "$fixture_dir/key.pem" "$fixture_pg:/tmp/fixture.key"
docker exec -u root "$fixture_pg" sh -c 'chown postgres:postgres /tmp/fixture.* && chmod 600 /tmp/fixture.key'
docker exec "$fixture_pg" psql -U postgres -d marketquest_audit -v ON_ERROR_STOP=1 -q \
  -c 'CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth;' \
  -c "ALTER SYSTEM SET ssl_cert_file='/tmp/fixture.crt'" \
  -c "ALTER SYSTEM SET ssl_key_file='/tmp/fixture.key'" \
  -c "ALTER SYSTEM SET ssl='on'" \
  -c 'SELECT pg_reload_conf()' >/dev/null

admission_hook=()
if [[ "${MQ_ADMISSION_FIXTURE:-}" == 1 ]]; then
  docker exec "$fixture_pg" psql -U postgres -d marketquest_audit -v ON_ERROR_STOP=1 -q \
    -c 'CREATE ROLE supabase_auth_admin'
  docker exec -i "$fixture_pg" psql -U postgres -d marketquest_audit -v ON_ERROR_STOP=1 -q \
    < supabase/operations/auth-admission.sql
  admission_hook=(-e GOTRUE_HOOK_BEFORE_USER_CREATED_ENABLED=true
    -e GOTRUE_HOOK_BEFORE_USER_CREATED_URI=pg-functions://postgres/public/mq_before_user_created)
fi

fixture_signing_key=isolated-audit-fixture-signing-key-not-for-production
containers+=("$(docker run -d --rm --name "$fixture_auth" --network "$fixture_net" \
  -p 127.0.0.1:3195:9999 -e API_EXTERNAL_URL=https://localhost:3196/auth/v1 \
  -e GOTRUE_API_HOST=0.0.0.0 -e GOTRUE_API_PORT=9999 -e GOTRUE_DB_DRIVER=postgres \
  -e "GOTRUE_DB_DATABASE_URL=postgres://postgres:mq-fixture-local-pg@$fixture_pg:5432/marketquest_audit?search_path=auth" \
  -e DB_NAMESPACE=auth -e GOTRUE_SITE_URL=http://127.0.0.1:3193 \
  -e GOTRUE_URI_ALLOW_LIST=http://127.0.0.1:3193/profile,http://127.0.0.1:3193/ \
  -e "GOTRUE_JWT_SECRET=$fixture_signing_key" -e GOTRUE_JWT_ADMIN_ROLES=service_role \
  -e GOTRUE_JWT_EXP=180 -e GOTRUE_EXTERNAL_EMAIL_ENABLED=true -e GOTRUE_MAILER_AUTOCONFIRM=false \
  -e GOTRUE_MAILER_OTP_EXP=3600 -e "GOTRUE_SMTP_HOST=$fixture_mail" -e GOTRUE_SMTP_PORT=1025 \
  -e GOTRUE_SMTP_ADMIN_EMAIL=sender@example.test -e GOTRUE_SMTP_MAX_FREQUENCY=2s \
  -e GOTRUE_RATE_LIMIT_EMAIL_SENT=100 -e GOTRUE_MAILER_URLPATHS_CONFIRMATION=/verify \
  -e GOTRUE_MAILER_URLPATHS_RECOVERY=/verify "${admission_hook[@]}" supabase/gotrue:v2.185.0)")
for attempt in $(seq 1 25); do
  if curl -fsS http://127.0.0.1:3195/health >/dev/null 2>&1; then break; fi
  sleep 1
done
curl -fsS http://127.0.0.1:3195/health >/dev/null
if [[ "${MQ_ADMISSION_FIXTURE:-}" == 1 ]]; then
  node scripts/verify-auth-admission.mjs
  exit
fi
docker exec "$fixture_pg" psql -U postgres -d marketquest_audit -v ON_ERROR_STOP=1 -q -c 'GRANT USAGE ON SCHEMA auth TO authenticated'
for migration in supabase/migrations/*.sql; do
  docker exec -i "$fixture_pg" psql -U postgres -d marketquest_audit -v ON_ERROR_STOP=1 -q < "$migration"
done

node --input-type=module - "$fixture_dir" <<'JS' &
import { createServer } from "node:https";
import { request } from "node:http";
import { readFileSync } from "node:fs";
const dir = process.argv[2];
createServer({
  key: readFileSync(dir + "/key.pem"),
  cert: readFileSync(dir + "/cert.pem"),
}, (incoming, response) => {
  const cors = {
    "access-control-allow-origin": "http://127.0.0.1:3193",
    "access-control-allow-methods": "GET, POST, PUT, DELETE, OPTIONS",
    "access-control-allow-headers": "authorization, apikey, content-type, x-client-info, x-supabase-api-version",
  };
  if (incoming.method === "OPTIONS") {
    response.writeHead(204, cors).end();
    return;
  }
  const upstream = request({
    hostname: "127.0.0.1",
    port: 3195,
    path: incoming.url.replace(/^\/auth\/v1(?=\/|$)/, ""),
    method: incoming.method,
    headers: { ...incoming.headers, "x-forwarded-proto": "https" },
  }, (reply) => {
    response.writeHead(reply.statusCode, { ...reply.headers, ...cors });
    reply.pipe(response);
  });
  upstream.on("error", () => response.writeHead(502).end());
  incoming.pipe(upstream);
}).listen(3196, "127.0.0.1");
JS
children+=("$!")

export NEXT_PUBLIC_SUPABASE_URL=https://localhost:3196
export NEXT_PUBLIC_SUPABASE_ANON_KEY=local-fixture-key
export NEXT_PUBLIC_GOOGLE_ENABLED=false
export NODE_EXTRA_CA_CERTS="$fixture_dir/cert.pem"
export DATABASE_URL=postgres://postgres:mq-fixture-local-pg@127.0.0.1:3194/marketquest_audit
export APP_MODE=hosted
export APP_ORIGIN=http://127.0.0.1:3193
export AI_PAID_CALLS_ENABLED=false
export AI_GEMINI_FREE_TIER_ENABLED=false
export EMAIL_ENABLED=false
export CRON_SECRET=isolated-fixture-only
export MQ_AUTH_AUDIT=loopback
export MQ_V4_SECRET="$(openssl rand -hex 32)" MQ_V4_EPOCH=28000000
export SUPABASE_SERVICE_ROLE_KEY="$(node - "$fixture_signing_key" <<'JS'
const { createHmac } = require("node:crypto");
const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
const payload = encode({ alg: "HS256", typ: "JWT" }) + "." +
  encode({ role: "service_role", exp: Math.floor(Date.now() / 1000) + 3600 });
process.stdout.write(payload + "." +
  createHmac("sha256", process.argv[2]).update(payload).digest("base64url"));
JS
)"

npm run build
node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 3193 >"$fixture_dir/app.log" 2>&1 &
children+=("$!")
for attempt in $(seq 1 20); do
  if curl -fsS "$APP_ORIGIN" >/dev/null 2>&1; then break; fi
  sleep 1
done
curl -fsS "$APP_ORIGIN" >/dev/null
node scripts/verify-auth-audit.mjs

#!/usr/bin/env bash
set -Eeuo pipefail
# Run on the Linux backend host before enabling the new rollout.
root="$HOME/.dinevina"
config="$root/traffic"
[[ -f "$root/current" && -f "$root/.env" ]]
if [[ -e "$config/default.conf" ]]; then
  echo 'Proxy already configured. Inspect it rather than resetting active traffic.' >&2
  exit 1
fi
curl --fail --silent --show-error --max-time 10 http://127.0.0.1:8080/api/health >/dev/null
mkdir -p "$config"
cp "$root/current" "$config/legacy.sha"
cat > "$config/default.conf" <<'NGINX'
server {
    listen 8082;
    location / {
        client_max_body_size 5m;
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $http_host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $http_x_forwarded_proto;
        add_header X-DineVina-Upstream 8080 always;
    }
}
NGINX
export PROXY_CONFIG_DIR="$config"
docker compose --project-name dinevina-proxy -f "$(dirname "$0")/compose.proxy.yaml" up -d --wait
curl --fail --silent --show-error --max-time 10 http://127.0.0.1:8082/api/health >/dev/null
echo 'Proxy is ready on 8082. Update the GCP upstream and verify it before enabling deployments.'

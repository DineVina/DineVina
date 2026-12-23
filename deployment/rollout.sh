#!/usr/bin/env bash
set -Eeuo pipefail

repo=${1:?image repository required}
sha=${2:?commit SHA required}
[[ "$repo" =~ ^[a-z0-9_.-]+/[a-z0-9_.-]+$ && "$sha" =~ ^[a-f0-9]{40}$ ]]
root="$HOME/.dinevina"
incoming="$root/incoming/$sha"
release="$root/releases/$sha"
config="$root/traffic/default.conf"
if [[ ! -f "$root/.env" || ! -f "$incoming/compose.slot.yaml" || ! -f "$config" || ! -f "$root/current" ]]; then
  echo 'Missing rollout prerequisites; complete the traffic proxy setup first.' >&2
  exit 1
fi
exec 9>"$root/rollout.lock"
flock -n 9 || { echo 'Another rollout is running.' >&2; exit 1; }
old_port=$(sed -n 's/^[[:space:]]*proxy_pass http:\/\/127\.0\.0\.1:\([0-9]*\);$/\1/p' "$config")
case "$old_port" in
  8080|18082) new_port=18081; slot=blue ;;
  18081) new_port=18082; slot=green ;;
  *) echo 'Unknown active upstream; refusing deployment.' >&2; exit 1 ;;
esac
# The external route must already pass through the stable proxy; otherwise a
# successful local switch could take the public service offline.
headers=$(mktemp "$root/headers.XXXXXXXX")
cleanup() { rm -f "$headers"; [[ -z "${registry_config:-}" ]] || rm -rf "$registry_config"; }
trap cleanup EXIT
curl --fail --silent --show-error --max-time 20 -D "$headers" -o /dev/null https://dinevina.duckdns.org/api/health
tr -d '\r' < "$headers" | grep -Eiq "^X-DineVina-Upstream: $old_port$" || { echo 'Public API is not routed through the expected proxy.' >&2; exit 1; }
mkdir -p "$release"
cp "$incoming/compose.slot.yaml" "$release/compose.slot.yaml"
export IMAGE_REPOSITORY="$repo" IMAGE_TAG="$sha" SLOT_PORT="$new_port"
if [[ -n "${3:-}" ]]; then
  registry_user=$3
  [[ "$registry_user" =~ ^[a-zA-Z0-9-]+(\[bot\])?$ ]]
  registry_config=$(mktemp -d "$root/registry.XXXXXXXX")
  export DOCKER_CONFIG="$registry_config"
  docker login ghcr.io --username "$registry_user" --password-stdin
fi
compose() {
  docker compose --project-name "dinevina-$1" --env-file "$root/.env" -f "$2/compose.slot.yaml" "${@:3}"
}
compose "$slot" "$release" config --quiet
compose "$slot" "$release" pull
compose "$slot" "$release" run --rm --no-deps api python -m app.migrate
# Record the slot before it can become active, to allow recovery after interruption.
printf '%s\n' "$sha" > "$root/traffic/$slot.sha.tmp"
mv "$root/traffic/$slot.sha.tmp" "$root/traffic/$slot.sha"
switched=0
rollback() {
  status=$?
  trap - ERR
  if [[ "$switched" == 1 ]]; then
    cp "$root/traffic/previous.conf.bak" "$config"
    docker exec dinevina-proxy-proxy-1 nginx -t && docker exec dinevina-proxy-proxy-1 nginx -s reload || echo 'Proxy rollback failed; leave both backends running and inspect immediately.' >&2
  fi
  echo 'Rollout failed; the previous backend has not been stopped.' >&2
  exit "$status"
}
trap rollback ERR
compose "$slot" "$release" up -d --wait --wait-timeout 300 --no-deps api
curl --fail --silent --show-error --max-time 10 "http://127.0.0.1:$new_port/api/health" >/dev/null
cp "$config" "$root/traffic/previous.conf.bak"
sed -e "s@proxy_pass http://127.0.0.1:$old_port;@proxy_pass http://127.0.0.1:$new_port;@" -e "s/X-DineVina-Upstream $old_port/X-DineVina-Upstream $new_port/" "$config" > "$root/traffic/default.conf.tmp"
mv "$root/traffic/default.conf.tmp" "$config"
switched=1
docker exec dinevina-proxy-proxy-1 nginx -t
docker exec dinevina-proxy-proxy-1 nginx -s reload
# Nginx reload is asynchronous; allow the new workers time to accept traffic.
verified=0
for attempt in 1 2 3 4 5; do
  if curl --fail --silent --show-error --max-time 20 -D "$headers" -o /dev/null https://dinevina.duckdns.org/api/health &&
     tr -d '\r' < "$headers" | grep -Eiq "^X-DineVina-Upstream: $new_port$"; then
    verified=1
    break
  fi
  [[ "$attempt" == 5 ]] || sleep 1
done
[[ "$verified" == 1 ]]
printf '%s\n' "$sha" > "$root/current.tmp"
mv "$root/current.tmp" "$root/current"
trap - ERR
# Let existing requests on old Nginx workers finish before stopping the backend.
sleep "${DINEVINA_DRAIN_SECONDS:-30}"
if [[ "$old_port" == 8080 ]]; then
  old_sha=$(cat "$root/traffic/legacy.sha")
  IMAGE_TAG="$old_sha" docker compose --project-name dinevina-dev --env-file "$root/.env" -f "$root/releases/$old_sha/compose.prod.yaml" stop api
else
  if [[ "$old_port" == 18081 ]]; then old_slot=blue; else old_slot=green; fi
  old_sha=$(cat "$root/traffic/$old_slot.sha")
  SLOT_PORT="$old_port" IMAGE_TAG="$old_sha" compose "$old_slot" "$root/releases/$old_sha" stop api
fi
rm -rf "$incoming"
echo "Deployment healthy: $sha ($slot)"

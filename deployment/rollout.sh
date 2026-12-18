#!/usr/bin/env bash
set -Eeuo pipefail

repo=${1:?image repository required}
sha=${2:?commit SHA required}
[[ "$repo" =~ ^[a-z0-9_.-]+/[a-z0-9_.-]+$ && "$sha" =~ ^[a-f0-9]{40}$ ]]
root="$HOME/.dinevina"
incoming="$root/incoming/$sha"
release="$root/releases/$sha"
[[ -f "$root/.env" && -f "$incoming/compose.prod.yaml" ]]
mkdir -p "$release"
cp "$incoming/compose.prod.yaml" "$release/compose.prod.yaml"
export IMAGE_REPOSITORY="$repo" IMAGE_TAG="$sha"
if [[ -n "${3:-}" ]]; then
  registry_user=$3
  [[ "$registry_user" =~ ^[a-zA-Z0-9-]+(\[bot\])?$ ]]
  registry_config=$(mktemp -d "$root/registry.XXXXXXXX")
  cleanup_registry() {
    rm -f "$registry_config/config.json"
    rmdir "$registry_config"
  }
  trap cleanup_registry EXIT
  export DOCKER_CONFIG="$registry_config"
  docker login ghcr.io --username "$registry_user" --password-stdin
fi
compose() {
  docker compose --project-name dinevina-dev --env-file "$root/.env" -f "$1/compose.prod.yaml" "${@:2}"
}
# Download before touching the running containers.
compose "$release" config --quiet
compose "$release" pull
# A failed migration leaves the running release untouched.
compose "$release" run --rm --no-deps api python -m app.migrate
previous=''
if [[ -f "$root/current" ]]; then
  read -r previous < "$root/current"
  [[ "$previous" =~ ^[a-f0-9]{40}$ && -f "$root/releases/$previous/compose.prod.yaml" ]]
fi
rollback() {
  echo "Rollout failed; attempting to restore the previous release." >&2
  if [[ -n "$previous" ]]; then
    export IMAGE_TAG="$previous"
    services=(api)
    if compose "$root/releases/$previous" config --services | grep -Fxq web; then
      services+=(web)
    fi
    compose "$root/releases/$previous" up -d --wait --wait-timeout 120 --no-deps "${services[@]}" || echo 'Rollback failed; inspect docker compose logs on the VPS.' >&2
  else
    compose "$release" stop api || true
    echo 'No previous release exists; application services stopped.' >&2
  fi
}
trap rollback ERR
# The old web container owns the public port. Stop it only after the new
# image is available, and restore the previous release if the transition fails.
if [[ -n "$previous" ]] && IMAGE_TAG="$previous" compose "$root/releases/$previous" config --services | grep -Fxq web; then
  IMAGE_TAG="$previous" compose "$root/releases/$previous" stop web
fi
compose "$release" up -d --wait --wait-timeout 120 --remove-orphans
printf '%s\n' "$sha" > "$root/current.tmp"
mv "$root/current.tmp" "$root/current"
trap - ERR
rm -rf "$incoming"
echo "Deployment healthy: $sha"

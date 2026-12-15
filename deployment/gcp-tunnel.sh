#!/usr/bin/env bash
set -Eeuo pipefail

# Run on the EC2 deployment host from a checkout. Existing keys and the
# independently verified GCP host key must be provisioned beforehand.
api_image=${1:?Pass the deployed API image pinned by SHA}
[[ "$api_image" =~ ^ghcr\.io/[a-z0-9_.-]+/[a-z0-9_.-]+-api:[a-f0-9]{40}$ ]]
root="$HOME/.dinevina/gcp-tunnel"
[[ -s "$root/id_ed25519" && -s "$root/known_hosts" ]]
if docker inspect dinevina-gcp-tunnel >/dev/null 2>&1; then
  echo 'Tunnel container already exists; inspect it before making changes.' >&2
  exit 1
fi

script_dir=$(cd -- "$(dirname -- "$0")" && pwd)
docker build --build-arg "API_IMAGE=$api_image" \
  --build-arg "TUNNEL_UID=$(id -u)" --build-arg "TUNNEL_GID=$(id -g)" \
  -f "$script_dir/Dockerfile.gcp-tunnel" -t dinevina-gcp-tunnel:local "$script_dir"
docker run -d --name dinevina-gcp-tunnel --network dinevina-dev_default \
  --restart unless-stopped --read-only --cap-drop ALL --security-opt no-new-privileges \
  -v "$root/id_ed25519:/keys/id_ed25519:ro" -v "$root/known_hosts:/keys/known_hosts:ro" \
  dinevina-gcp-tunnel:local -N -i /keys/id_ed25519 \
  -o IdentitiesOnly=yes -o BatchMode=yes -o StrictHostKeyChecking=yes \
  -o UserKnownHostsFile=/keys/known_hosts -o ExitOnForwardFailure=yes \
  -o ServerAliveInterval=20 -o ServerAliveCountMax=3 \
  -L 0.0.0.0:15432:127.0.0.1:5432 nhankun2006@8.231.251.62

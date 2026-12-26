#!/usr/bin/env bash
set -Eeuo pipefail
# On EC2, after provisioning a dedicated, permitopen-restricted SSH key and pinning the host key.
root="$HOME/.dinevina/rustfs-tunnel"
[[ -s "$root/id_ed25519" && -s "$root/known_hosts" ]]
if docker inspect dinevina-rustfs-tunnel >/dev/null 2>&1; then
  echo 'Tunnel already exists; inspect it rather than replacing it.' >&2
  exit 1
fi
if ! docker image inspect dinevina-gcp-tunnel:local >/dev/null 2>&1; then
  echo 'Existing tunnel image is missing; build it with deployment/gcp-tunnel.sh prerequisites.' >&2
  exit 1
fi
docker run -d --name dinevina-rustfs-tunnel --network dinevina-dev_default \
  --restart unless-stopped --read-only --cap-drop ALL --security-opt no-new-privileges \
  -v "$root/id_ed25519:/keys/id_ed25519:ro" -v "$root/known_hosts:/keys/known_hosts:ro" \
  dinevina-gcp-tunnel:local -N -i /keys/id_ed25519 \
  -o IdentitiesOnly=yes -o BatchMode=yes -o StrictHostKeyChecking=yes \
  -o UserKnownHostsFile=/keys/known_hosts -o ExitOnForwardFailure=yes \
  -o ServerAliveInterval=20 -o ServerAliveCountMax=3 \
  -L 0.0.0.0:19000:127.0.0.1:19000 nhankun2006@8.231.251.62

#!/usr/bin/env bash
set -Eeuo pipefail
# Run as a sudo-capable operator on the DineVina VM; pass a verified release zip.
archive=${1:?Usage: install-gcp.sh /path/to/rustfs-linux-x86_64-musl-v1.0.7.zip}
expected=c90a40ba8cdc1468c71029a4d65fdd13449720183d3a8e00bc61ab09fcd448a5
printf '%s  %s\n' "$expected" "$archive" | sha256sum --check --status
command -v python3 >/dev/null
sudo -n true
if sudo test -e /etc/systemd/system/dinevina-rustfs.service || sudo test -e /etc/dinevina/rustfs.env; then
  echo 'RustFS service or credentials already exist; refusing to overwrite.' >&2
  exit 1
fi
systemctl is-active --quiet postgresql
available=$(awk '/MemAvailable:/ {print $2}' /proc/meminfo)
if (( available < 350000 )); then echo 'Insufficient available RAM for trial.' >&2; exit 1; fi
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
python3 -m zipfile -e "$archive" "$scratch"
sudo install -m 0755 "$scratch/rustfs" /usr/local/bin/dinevina-rustfs-1.0.7
sudo install -d -m 0700 /etc/dinevina
sudo python3 - <<'PY'
import os
import secrets
fd = os.open('/etc/dinevina/rustfs.env', os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
with os.fdopen(fd, 'w') as f:
    f.write('RUSTFS_ACCESS_KEY=' + secrets.token_hex(16) + '\n')
    f.write('RUSTFS_SECRET_KEY=' + secrets.token_hex(24) + '\n')
PY
sudo tee /etc/systemd/system/dinevina-rustfs.service >/dev/null <<'UNIT'
[Unit]
Description=DineVina RustFS trial (local only)
After=network.target

[Service]
Type=simple
DynamicUser=yes
StateDirectory=dinevina-rustfs
WorkingDirectory=/var/lib/dinevina-rustfs
EnvironmentFile=/etc/dinevina/rustfs.env
Environment=RUSTFS_ADDRESS=127.0.0.1:19000
Environment=RUSTFS_OBS_LOGGER_LEVEL=warn
ExecStart=/usr/local/bin/dinevina-rustfs-1.0.7 server /var/lib/dinevina-rustfs
Restart=on-failure
RestartSec=5
MemoryHigh=200M
MemoryMax=256M
CPUQuota=50%
NoNewPrivileges=yes
PrivateTmp=yes
ProtectHome=yes
ProtectSystem=strict

[Install]
WantedBy=multi-user.target
UNIT
sudo systemctl daemon-reload
sudo systemctl start dinevina-rustfs
if ! timeout 45 bash -c 'until curl -fsS http://127.0.0.1:19000/health >/dev/null; do sleep 2; done' || ! systemctl is-active --quiet postgresql; then
  sudo systemctl stop dinevina-rustfs
  echo 'Trial failed; RustFS stopped. Inspect journal and PostgreSQL before retrying.' >&2
  exit 1
fi
sudo systemctl enable dinevina-rustfs >/dev/null
printf 'RustFS trial started on loopback; PostgreSQL remains active.\n'
systemctl show dinevina-rustfs -p ActiveState -p MemoryCurrent -p MemoryMax
awk '/MemAvailable:/ {print}' /proc/meminfo

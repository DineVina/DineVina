# Frontend failover on the GCP VM

The architecture and tradeoffs are recorded in [ADR.md](ADR.md). Remaining
availability work is tracked in [issue #67](https://github.com/nhankun2006/DineVina/issues/67).

`dinevina-demo.duckdns.org` points to the VM. Its TLS Nginx server includes
`/etc/nginx/snippets/dinevina-frontend-failover.conf`. Nginx proxies frontend
requests to `dinevina-web.vercel.app`, verifies its TLS certificate, and serves
`/var/www/dinevina-failover` when the origin times out or returns 500, 502,
503, or 504. Fallback responses have `X-DineVina-Origin: gcp-fallback`.
Requests under `/api/` go directly to the same backend used by Vercel. The
existing backend connection is HTTP and should be upgraded when an HTTPS
endpoint becomes available.

The systemd timer runs `sync.py` every five minutes. It downloads the Vite
entry point and referenced assets, then replaces the fallback index only if
all downloads succeeded and the origin index did not change during the sync.
Previously downloaded assets are retained for existing browser sessions.
Check `systemctl list-timers dinevina-frontend-sync.timer` and
`journalctl -u dinevina-frontend-sync.service`. Failed syncs retain the last
complete snapshot. Future frontend deployments should verify that their assets
are captured by the synchronizer; new asset formats may need support.

This is request-level passive failover; the VM, Nginx, DuckDNS, and the shared
API remain common dependencies. An outage immediately after a Vercel release
can leave the fallback up to one timer interval behind. A browser that loaded
new HTML before the snapshot completed may lack matching assets during an
outage. The mirror retains old assets and therefore needs disk usage monitoring.
Vercel 4xx responses and failures after response headers are sent do not trigger
this fallback.

The previous server configuration is saved on the VM at
`/etc/nginx/sites-available/default.dinevina-backup`. To restore it, copy that
file over `/etc/nginx/sites-available/default`, run `sudo nginx -t`, then
`sudo systemctl reload nginx`; disable the timer separately if no longer needed.

## Installation on the existing VM

These files describe the deployed VM, including its local DNS resolver, CA
bundle and backend address. Review them before applying elsewhere. From the
repository root on the VM:

```sh
sudo install -m 755 deployment/frontend-failover/sync.py /usr/local/sbin/dinevina-frontend-sync
sudo /usr/local/sbin/dinevina-frontend-sync
sudo install -m 644 deployment/frontend-failover/nginx-locations.conf /etc/nginx/snippets/dinevina-frontend-failover.conf
sudo install -m 644 deployment/frontend-failover/dinevina-frontend-sync.service deployment/frontend-failover/dinevina-frontend-sync.timer /etc/systemd/system/
```

Back up the existing Nginx server configuration outside its enabled include
paths. Replace its existing frontend and `/api/` locations with
`include /etc/nginx/snippets/dinevina-frontend-failover.conf;` inside the TLS
server block; keep its HTTPS certificate and HTTP redirect configuration.
Validate with `sudo nginx -t` before `sudo systemctl reload nginx`, and restore
the backup if validation fails. Enable synchronization with
`sudo systemctl daemon-reload` and
`sudo systemctl enable --now dinevina-frontend-sync.timer`.

Verify `/`, `/gioi-thieu`, an asset referenced by the returned HTML, and
`/api/health` through the public hostname. Test failover on an isolated local
Nginx listener with an unreachable origin; check the fallback header and both
HTML and asset responses before changing live traffic.

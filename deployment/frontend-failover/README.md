# Frontend failover on the GCP VM

> Historical deployment snapshot: the customer portal now uses [dinevina.duckdns.org](https://dinevina.duckdns.org/). The older hostname references below describe the configuration observed in December 2026 and should not be used as current setup instructions.

The architecture and tradeoffs are recorded in [ADR.md](ADR.md). Remaining
availability work is tracked in [ADR 0010](../../docs/adr/0010-availability-scope-and-recovery.md).

The intended hostname is `dinevina-demo.duckdns.org`. On 2026-12-16 it did not
resolve from the operator's environment; HTTPS succeeded when explicitly mapped
to the VM IP, so DNS needs investigation. The TLS Nginx server includes
`/etc/nginx/snippets/dinevina-frontend-failover.conf`. Nginx proxies frontend
requests to `dinevina-web.vercel.app`, verifies its TLS certificate, and serves
`/var/www/dinevina-failover` when the origin times out or returns 500, 502,
503, or 504. Fallback responses have `X-DineVina-Origin: gcp-fallback`.
Requests under `/api/` go directly to the same backend used by Vercel. The
existing backend connection is HTTP and should be upgraded when an HTTPS
endpoint becomes available.

The VM configuration checked on 2026-12-16 listens on ports 80 and 443 on
IPv4 and IPv6. Its routes are:

| Listener and path | Destination or response |
| --- | --- |
| HTTP, host `dinevina-demo.duckdns.org` | 301 redirect to HTTPS, preserving the request URI |
| HTTP, host `8.231.251.62` | 404 |
| HTTPS `/api/` | HTTP proxy to `15.134.77.76:8080`, preserving the request URI |
| HTTPS `/assets/` | Vercel origin; on the selected failures above, serve the matching local fallback asset or return 404 |
| HTTPS `/` and other paths | Vercel origin; on the selected failures above, serve the local fallback `index.html` |

The HTTPS server recognizes `dinevina-demo.duckdns.org` and `8.231.251.62`;
its certificate is configured for the DuckDNS hostname. The API route has no
local fallback. These routes describe the checked configuration, not a live
health check of either upstream.

After setup below, GitHub Actions requests a sync when Vercel reports a
successful status for the current `dev` commit. The systemd timer also runs
`sync.py` every five minutes. Both sync the public production origin, not the
deployment URL in the status. The script downloads the Vite
entry point and referenced assets, then replaces the fallback index only if
all downloads succeeded and the origin index did not change during the sync.
When the index changes, the previous index is saved as `previous-index.html`;
unchanged syncs do not overwrite it. Assets are retained for rollback and
existing browser sessions.
Check `systemctl list-timers dinevina-frontend-sync.timer` and
`journalctl -u dinevina-frontend-sync.service`. Failed syncs retain the last
complete snapshot. Future frontend deployments should verify that their assets
are captured by the synchronizer; new asset formats may need support.

This is request-level passive failover; the VM, Nginx, DuckDNS, and the shared
API remain common dependencies. The trigger may be delayed, missed, or arrive
before the production alias updates; the timer retries. An outage immediately
after a release can leave the fallback behind. A browser that loaded
new HTML before the snapshot completed may lack matching assets during an
outage. The mirror retains old assets and therefore needs disk usage monitoring.
Vercel 4xx responses and failures after response headers are sent do not trigger
this fallback.

The previous server configuration is saved on the VM at
`/etc/nginx/sites-available/default.dinevina-backup`. It predates the removal
of the old static frontend and backend service on 2026-12-16, so do not restore
it unchanged: inspect and update its paths and upstreams first. Validate any
replacement with `sudo nginx -t` before reloading, and disable the timer
separately if no longer needed.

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
server block; keep its HTTPS certificate and review the HTTP server configuration.
Validate with `sudo nginx -t` before `sudo systemctl reload nginx`, and restore
the backup if validation fails. Enable synchronization with
`sudo systemctl daemon-reload` and
`sudo systemctl enable --now dinevina-frontend-sync.timer`.

## Trigger setup and rollback

After merging, install the updated `sync.py` on the VM using the installation
command above. Create a dedicated SSH user and key for GitHub Actions; give
that user passwordless sudo access only to the exact command
`/usr/bin/systemctl start dinevina-frontend-sync.service` (verify the
`systemctl` path on the VM). Restrict the SSH key and protect the private key.
Create the GitHub environment `frontend-fallback` with these environment secrets:

- `FALLBACK_HOST`, `FALLBACK_USER`, `FALLBACK_SSH_KEY`, and
  `FALLBACK_KNOWN_HOSTS` (the verified SSH host key entry).
- Optionally set the environment variable `FALLBACK_PORT` (default `22`).

The workflow listens for the `Vercel` success status for this project's Vercel
URL and checks that its SHA is the current `dev` head. Failed and old commit
statuses are ignored; a preview status on the same SHA can also trigger a sync,
which still reads the production origin. It can also be started
manually from Actions on `dev`. Check the Actions run and VM journal after a
production release. The status is only a trigger: confirm the live origin and
fallback index match after the sync, since the public alias may update later.
If the workflow or SSH fails, the timer continues to retry independently.

To restore the previous fallback, first disable the workflow and stop the timer
and any running sync, then atomically replace `index.html` with a copy of
`previous-index.html`. Verify the restored index and referenced assets on an
isolated listener. Re-enable the workflow and timer when ready to follow the
live Vercel release again; otherwise the next sync overwrites the rollback.
This changes only the fallback served during an origin failure, not Vercel.

Verify `/`, `/gioi-thieu`, an asset referenced by the returned HTML, and
`/api/health` through the public hostname. Test failover on an isolated local
Nginx listener with an unreachable origin; check the fallback header and both
HTML and asset responses before changing live traffic.

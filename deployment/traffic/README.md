# Backend traffic switch and uptime monitoring

The API stays on the existing EC2 host and GCP database tunnel. A stable Nginx
proxy on EC2 port 8082 directs traffic to the current API. Two Compose projects
(`dinevina-blue`, `dinevina-green`) bind only to localhost on ports 18081 and
18082 and share the existing `dinevina-dev_default` network for the database
tunnel. Rollout pulls the new image, runs database migrations, starts the idle
slot, checks `/api/health`, reloads Nginx, checks the public health endpoint and
only then waits 30 seconds and stops the previous API. An unsuccessful switch
restores the previous proxy config and keeps the old API running. The proxy is a
single point of failure; this is not host-level high availability. Requests
lasting more than the drain interval can be interrupted. `/api/health` confirms
the application responds but does not continuously verify the database.
Database migrations must remain compatible with both versions while they run
concurrently. Image rollback does not undo schema changes.

## Verified deployment on 2026-12-22

The GCP Nginx upstream now routes the customer, partner and admin APIs through
the EC2 proxy. Two live rollout smoke tests reused the then-current API image:
legacy to blue, then blue to green. Continuous public health probes returned
200 for 61 and 41 requests respectively. These checks did not exercise a new
image or sustained load. In the concurrent period the lowest observed available
memory snapshot was 167 MiB; monitor memory and latency on future rollouts.

The public status page and PostgreSQL monitor have been configured. No
notification destination has been configured; dashboard status alone does not
send alerts. Protect the dashboard login and the Kuma volume containing the
PostgreSQL monitor's credentials.

## One-time setup for a new installation

1. Pause backend deployments during this setup. On EC2, verify there is sufficient spare memory for two APIs and the proxy,
   Docker Compose supports `up --wait`, and port 8082 is unused. Verify the
   existing API on port 8080, the `dinevina-dev_default` network, tunnel and
   `~/.dinevina/current`. Arrange a maintenance/recovery window and record the
   current GCP Nginx configuration. Configure the security group/firewall so
   only the GCP proxy can access EC2 port 8082; do not expose ports 18081/18082.
2. Copy `deployment/traffic/` to EC2 and run `bash bootstrap.sh` in that
   directory as the deployment user. It starts the proxy on 8082 pointing to
   the still-running API on 8080. If the proxy already exists, inspect its
   configuration and health instead; the script refuses to overwrite it.
3. On GCP, change the `/api/` upstream in the active Nginx configuration from
   EC2 port 8080 to port 8082. Validate with `sudo nginx -t` and reload Nginx;
   do not restart it. Check that the public `/api/health` returns HTTP 200 and
   header `X-DineVina-Upstream: 8080`, and check `/api/venues`. If validation or
   checks fail, restore the old GCP Nginx configuration and reload; leave the
   existing API on 8080 running.
4. Only after successful public checks, merge the rollout change. The first
   deployment starts blue on 18081, verifies it, switches and stops the legacy
   API. Subsequent deployments alternate slots. The deploy script refuses to
   proceed if the public endpoint is not routed through the expected proxy.
   Monitor API responses during two successive deployments and verify rollback
   with a deliberately unhealthy candidate in a safe test environment.

## Recovery

The active proxy config is `~/.dinevina/traffic/default.conf`; slot image SHAs
are in `blue.sha`, `green.sha`, and `legacy.sha`. Each release has its own
`compose.slot.yaml`. The `current` file records the most recently confirmed
SHA. Do not delete the legacy Compose database volume or the database tunnel.

The script restores `previous.conf.bak` if switching or the public health check
fails. If a process or host dies during the switch, compare the public response
header, active Nginx configuration, running containers and the slot SHA files
before any change. The public header can differ from the configuration file if
Nginx did not reload. Restore a known-good config and run `docker exec
dinevina-proxy-proxy-1 nginx -t` followed by `docker exec
dinevina-proxy-proxy-1 nginx -s reload`; verify the public health endpoint and
venue API before stopping anything. A failure stopping the old API after a
successful switch leaves both running and needs manual cleanup. Keep old
release images available and check schema compatibility before rolling back.
Do not run simultaneous manual and CI deployments; the script uses a host
`flock`, but manual operations must respect it too.

## External check and outage measurement

`.github/workflows/availability-check.yml` probes the three portals,
`/api/health` and `/api/venues` from GitHub Actions every 30 minutes, outside
both hosts. A run fails when a URL is down for 45 seconds or is still down when
the one-minute probe ends. GitHub sends scheduled-run notifications to the
person who last changed the cron line, subject to their notification settings.
Other members can watch the Actions tab. Run it manually with **Run workflow**.

To measure an interruption during a release or an outage test, start the probe
before the change and stop the service only in an agreed maintenance window:

```bash
python3 deployment/monitoring/availability_probe.py --duration 300 --interval 1 \
  https://dinevina.duckdns.org/ https://dinevina.duckdns.org/api/venues
```

The JSON output lists each outage in seconds, accurate to about one interval.
The exit code is 1 if an outage reaches `--max-outage` (default 30 seconds) or
the URL is still down at the end. Targets are in
[ADR 0010](../../docs/adr/0010-availability-scope-and-recovery.md).

## Uptime Kuma on EC2

Run `docker compose -f deployment/monitoring/compose.yaml up -d` on the same
EC2 host after confirming capacity. It joins `dinevina-dev_default` so its
PostgreSQL monitor can reach the existing `dinevina-gcp-tunnel` at port 15432;
the database stays on GCP and is not exposed publicly. The dashboard binds to
`127.0.0.1:3001`. The public status page at `/status/dinevina` displays the three monitors without login; `/dashboard` retains authenticated administration. The status page custom CSS
hides its edit button; this is a visual preference, not an access control.
Administrators can manage status pages through `/manage-status-page` and remove
the CSS rule if they need the button back. The optional HTTPS route uses the EC2 and GCP Nginx templates
in `deployment/monitoring/`: route the status DNS name to GCP, install an
HTTP-only server for the ACME webroot, obtain a Let's Encrypt certificate with
`certbot certonly --webroot -w /var/www/dinevina-status-acme -d dinevina-status.duckdns.org`,
then install both templates, validate with `nginx -t`, and reload. Install
`deployment/monitoring/certbot-reload-nginx.sh` in
`/etc/letsencrypt/renewal-hooks/deploy/` so Nginx reloads renewed certificates. Restrict EC2 port 8082 to the
GCP host. Alternatively use an authenticated SSH or SSM port-forwarding
session. Create an administrator account immediately, then configure:

- HTTP monitor `DineVina API health` calls `/api/health` through the public
  hostname and checks that the backend responds with HTTP 200. This is an
  application liveness check, not a continuous database query.
- HTTP monitor `DineVina venues` calls `/api/venues` through the public hostname
  and checks HTTP 200 for the restaurant-list API.
- A PostgreSQL monitor using `dinevina-gcp-tunnel:15432`, the target database,
  a dedicated minimally privileged monitoring account and the query `SELECT 1`.
  Enter credentials only through the private dashboard; do not put them in Git,
  command history or logs. Restrict access to and back up the Kuma data volume,
  which contains monitor configuration and credentials.
- HTTP monitor `DineVina RustFS` gọi `http://dinevina-rustfs-tunnel:19000/health` để kiểm tra service và tunnel; đây không phải kiểm tra đọc/ghi bucket. Xem [runbook RustFS](../rustfs/README.md).
- A notification destination and suitable polling interval. Test a notification
  and test both monitors, including a controlled failure in a safe environment.

This database check tests the combined tunnel, authentication and query path;
`/api/health` alone does not verify the database after startup. Monitoring on the
same EC2 cannot send alerts when the host itself is down, so an independent
external check is needed for host-wide failure detection. Kuma and its monitors
are not automatically installed or configured by the API deployment workflow.

For the current EC2 installation, the administrator credential is in
`~/.dinevina/monitoring/admin-credentials` (mode 600). Do not print it in logs
or chat; change the password through the Kuma dashboard when appropriate.
The Compose file initializes Kuma's own SQLite database and caps its memory
at 192 MiB. This cap and the actual available memory must be tested under load.

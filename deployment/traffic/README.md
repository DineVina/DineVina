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

## One-time setup, before merging the rollout change

1. Pause backend deployments during this setup. On EC2, verify there is sufficient spare memory for two APIs and the proxy,
   Docker Compose supports `up --wait`, and port 8082 is unused. Verify the
   existing API on port 8080, the `dinevina-dev_default` network, tunnel and
   `~/.dinevina/current`. Arrange a maintenance/recovery window and record the
   current GCP Nginx configuration. Configure the security group/firewall so
   only the GCP proxy can access EC2 port 8082; do not expose ports 18081/18082.
2. Copy `deployment/traffic/` to EC2 and run `bash bootstrap.sh` in that
   directory as the deployment user. It starts the proxy on 8082 pointing to
   the still-running API on 8080. It refuses to overwrite existing proxy config.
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

The script restores `previous.conf` if switching or the public health check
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

## Uptime Kuma

Run `docker compose -f deployment/monitoring/compose.yaml up -d` on an
independent Linux host with Docker and persistent local storage. The dashboard
binds to `127.0.0.1:3001`; access it via an authenticated SSH tunnel, for
example `ssh -L 3001:127.0.0.1:3001 USER@MONITOR_HOST`, then open
`http://127.0.0.1:3001`. Create an administrator account immediately and
configure HTTP monitors for `https://dinevina.duckdns.org/api/health` and
`https://dinevina.duckdns.org/api/venues` (expected status 200), their polling
interval and notification destination. Test a notification. Keep the Kuma data
volume backed up and do not mount the Docker socket. Monitoring from the API
host itself cannot alert independently if that host fails. Kuma and its
monitors are not automatically installed or configured by API deployment.

# Backend traffic switch on one host

## Context

Issue #150 reports transient 502s. The existing Compose rollout replaces the
only API container on port 8080, leaving a period with no listener. Nginx logs
also show refused connections during later deployments, although the original
incident has not been conclusively attributed to a rollout.

## Decision

Run a stable Nginx proxy on the EC2 host and two alternating loopback-only API
slots on the existing Docker network. Start and health-check the new slot before
reloading the proxy. Check the public route after switching and retain the old
slot until then and a short drain period. Run Uptime Kuma on the same EC2 with a persistent volume to monitor the public
API and the PostgreSQL tunnel and database. Publish a read-only status page
without authentication and keep the administrative dashboard authenticated;
monitoring configuration includes database credentials.

## Alternatives and consequences

Disabling Kuma authentication entirely would also expose monitoring settings
and database connection credentials. A public read-only page satisfies the
need to view health without granting administrative access.

Recreating the single API container is simpler but interrupts service. A managed
load balancer or multi-host orchestrator provides greater availability but adds
infrastructure, operating cost and provisioning work. This choice limits the
change but leaves the host, proxy, network and database as single points of
failure; Kuma also cannot report a failure of its own host. Concurrent versions require backwards-compatible schema migrations;
30 seconds of draining is not a guarantee for longer requests. The health check
is not a database-readiness probe. Initial setup requires an explicitly verified
proxy cutover before the workflow is enabled.

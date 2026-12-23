# ADR: Vercel frontend with a GCP VM fallback

Status: Accepted and deployed on 2026-12-15

Historical hostname: the customer portal now uses `dinevina.duckdns.org`; the original decision below is retained as a record of the deployment at that time.

The deployment-triggered sync and previous-index retention below are proposed
in this change and require the VM and GitHub configuration in the runbook.

## Context

DineVina needs a demonstrable frontend availability scenario for a course
project. The team has a Vercel deployment, an existing GCP VM with Nginx and
a DuckDNS hostname, and SSH access to the VM. The existing VM frontend was an
older build, and its local API target was not running.

## Decision

Use the existing VM's TLS Nginx as the public reverse proxy for
`dinevina-demo.duckdns.org`. Send frontend traffic to
`dinevina-web.vercel.app` over verified HTTPS. On connection failure or selected
5xx responses, serve the most recent successfully mirrored Vercel build from
the VM. Mirror the Vite entry point and assets every five minutes using a
systemd timer and request a sync on a successful Vercel status for the current
`dev` commit. Publish the entry point only after recognized assets download and
the origin entry point remains unchanged. Save the preceding entry point and
retain its assets for manual rollback. Route `/api/` directly to the existing
backend configured for Vercel. Preserve the previous VM Nginx configuration
for rollback.

The `.vercel.app` hostname is an origin, not the public failover hostname.
DuckDNS points at the VM, so all requests pass through GCP. This is passive,
per-request fallback rather than continuous health monitoring.

## Alternatives

- A GCP load balancer with an Internet NEG adds infrastructure and cost; a
  global Internet NEG does not directly health-check the Vercel origin.
- Independent DNS or proxy failover could also tolerate a GCP VM outage, but
  requires a separate routing service and suitable DNS configuration.
- Manual switching is simpler but does not demonstrate automatic fallback.

## Consequences

The setup demonstrates recovery from selected Vercel frontend failures without
changing the user-facing domain. GCP VM/Nginx, DuckDNS and the shared API and
database remain common dependencies. The fallback can lag a deployment by a
sync interval, and assets for a newly loaded version can be missing during that
window. The status trigger can be delayed, missed, or arrive before the public
Vercel alias updates; it does not prove a particular release was mirrored. The
timer provides another attempt. The current backend connection uses HTTP. The regex-based mirror must
be revisited if the frontend starts emitting other asset formats or paths.
These limitations and follow-up work are tracked in
[ADR 0010](../../docs/adr/0010-availability-scope-and-recovery.md).

See [README.md](README.md) for operation, checks, and rollback.

# Availability scope and recovery

Status: Proposed. The recovery targets and accepted risks need team review.

## Context

[Issue #67](https://github.com/DineVina/DineVina/issues/67) was opened when the
GCP VM proxied a Vercel frontend. The three portals are now served directly
from Nginx on that VM (ADR 0003), and the API switches between two slots on one
EC2 host (ADR 0009). PostgreSQL runs on the same GCP VM as Nginx. This ADR
replaces the open availability questions in the
[original failover ADR](../../deployment/frontend-failover/ADR.md).

## Scope and targets

DineVina is a course project on one GCP VM and one EC2 host. The scope is to
keep serving through a normal release and to detect and recover manually from
a host failure. It does not include automatic failover between hosts.

The targets below are proposals. None has been measured in a full recovery
exercise.

| Failure | Effect | Handling | Recovery target |
| --- | --- | --- | --- |
| Frontend release | An open tab requests an old chunk | Nginx falls back to the previous bundle | No failed request for one earlier release |
| API release | The old slot stops | Health-checked slot switch, then drain | No interruption for requests under 30 s |
| Bad frontend bundle | Portal is broken | Restore the `.prev` directory or redeploy an earlier commit | 15 min |
| API process or EC2 host | All `/api/` calls fail, static pages still load | Restart the slot or host; see the [traffic runbook](../../deployment/traffic/README.md#recovery) | 1 h |
| Nginx or GCP VM | All portals and the database are lost | Restart or rebuild the VM | 4 h with a usable database backup |
| PostgreSQL data | Data loss | Restore a backup | No target: no automated backup is confirmed |
| DuckDNS or certificate | Portals are unreachable by name | Update the record or renew the certificate | Depends on the provider |

## Decision

1. Serve the current bundle, then the previous one, for hashed assets. Keep one
   earlier release per portal so disk use stays bounded. A container test checks
   this rule for all three portals.
2. Check the portals and API from GitHub Actions every 30 minutes. This runs
   outside both hosts, while Uptime Kuma runs on EC2 and cannot report the loss
   of its own host.
3. Measure interruptions with
   [`availability_probe.py`](../../deployment/monitoring/availability_probe.py)
   during releases and outage tests, so results can be compared.
4. Keep the single-host design for the course release, with the gaps below
   recorded as known risks.

## Alternatives

- **Managed load balancer or DNS failover with health checks.** This tolerates
  the loss of the GCP VM only if a second frontend origin exists. It also needs
  a domain whose DNS the team controls, because DuckDNS records hold a single
  address without health checks. It adds a recurring cost.
- **Second frontend host with manual DuckDNS update.** Low cost, and suitable
  as a next step. Pages would load, but API calls would still fail until the
  database is recovered, because PostgreSQL shares the lost VM.
- **Managed PostgreSQL or a streaming replica.** This removes the largest shared
  dependency. It adds cost and requires moving the tunnel and credentials.
  Tested backups come first, since a replica also copies accidental deletions.
- **TLS between GCP and EC2.** API traffic between the two hosts uses HTTP on
  port 8082, limited to the GCP address by the security group. That limits who
  can connect but does not encrypt traffic. Options are a certificate on the EC2
  proxy with `proxy_ssl_verify on`, or a WireGuard or SSH tunnel.

## Consequences

Releases have a tested asset fallback, and an outage of either host becomes
visible from outside. These gaps remain and need server access:

- Install the updated Nginx template on the GCP VM. Until then, production
  returns 404 for previous assets.
- Schedule PostgreSQL backups to storage outside the VM and test a restore.
- Encrypt API traffic between GCP and EC2.
- Test the loss of the GCP VM in a maintenance window.

GitHub can delay scheduled runs, so the external check is not a precise uptime
measurement.

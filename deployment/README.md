# Deploy `dev` to an AWS VPS

The EC2 backend now uses PostgreSQL on GCP through a restricted SSH tunnel. Its operating state and recovery notes are in [gcp-database.md](gcp-database.md) and [ADR 0001](adr/0001-gcp-self-hosted-database.md). The Compose database described below is retained for the previous deployment and remains a local-development option; do not replace the live `DATABASE_URL` with it without a data reconciliation and rollback plan.

A push to `dev` that changes `backend/`, API dependencies, `Dockerfile.api`, or deployment/CI configuration runs CI, builds an API image tagged with the commit SHA, publishes it to GHCR, and deploys it over SSH. Merge commits, squash merges and rebase merges all produce a push. The team coordinates changes through pull requests; a matching direct push to `dev` also triggers deployment. Frontend-only changes are deployed separately by Vercel. This single-host Compose rollout recreates containers and can briefly interrupt requests; it is not zero-downtime.

## 1. Prepare the instance

Use an EC2 instance with a static public IP or DNS, sufficient disk space, Docker Engine and the Docker Compose plugin. Install both using the official instructions for your instance OS. The image is built for `linux/amd64` by GitHub-hosted runners, so use an x86-64 instance. Create a dedicated non-root deployment account with SSH key authentication and permission to run Docker; membership in the Docker group is effectively root access. Confirm `docker compose version` and `docker info` work as that account. Configure the EC2 security group to allow SSH only from appropriate trusted sources (GitHub-hosted runner addresses are not fixed; use self-hosted runners or an appropriate controlled access solution if an IP allowlist is required), and allow the selected API port only from intended clients. The API connects to PostgreSQL on GCP through the separately managed `dinevina-gcp-tunnel` container on the `dinevina-dev_default` Docker network. Provision and monitor that tunnel separately; Compose does not create it. Restrict database access to authorized clients.

As the deployment user on the instance:

```bash
mkdir -p ~/.dinevina
chmod 700 ~/.dinevina
nano ~/.dinevina/.env
chmod 600 ~/.dinevina/.env
```

Configure the external GCP PostgreSQL URL in the deployment user's environment file. Use the tunnel hostname and port configured on the instance, URL-encode reserved characters in credentials, and use the connection security settings required by the database. `WEB_PORT` defaults to 8080. Do not log or commit the URL.

```dotenv
DATABASE_URL=postgresql://USER:PASSWORD@dinevina-gcp-tunnel:PORT/DATABASE
WEB_PORT=8080
```

The tunnel must already be running and attached to the Compose network before the API starts. Verify it with a database query from the API container, not just `/api/health`. Production Compose no longer starts a local PostgreSQL container. The first rollout removes the old Compose database container as an orphan; its named volume remains intact. Never remove the volume until its contents and backups have been reviewed.

The deployment workflow uses its short-lived `GITHUB_TOKEN` with `packages: read` to authenticate to GHCR on the VPS. The rollout stores Docker credentials in a temporary, private directory and removes it on exit. Ensure the API package is linked to this repository and accessible to its Actions token. For manual operations outside Actions, the deployment user can separately authenticate with a classic PAT limited to `read:packages`; never commit or log the token. Retain both current and previous SHA tags in GHCR.

Production startup runs demo seeds but does not create tables. Before replacing the API, CD verifies the existing schema baseline and runs pending database migrations from the same image. See the [migration guide](../backend/migrations/README.md) for bootstrap, compatibility, and recovery.

## 2. Configure GitHub

In repository Settings → Environments create `dev` (or it will be created by the first run); put the following secrets there, or use repository secrets. GitHub does not sync these from a local `.env` file; configure them separately:

- `VPS_HOST`: instance public IP or DNS name.
- `VPS_USER`: deployment account name.
- `VPS_SSH_KEY`: full private key for that account, including header and footer, without a passphrase for noninteractive Actions.
- `VPS_KNOWN_HOSTS`: complete OpenSSH `known_hosts` line for the instance and port. Verify its host-key fingerprint via the EC2 console or another trusted channel before storing it. For a non-default port use `[host]:port` form.

Set optional environment or repository variable `VPS_PORT` (default `22`). Enable GitHub Actions and package write access for `GITHUB_TOKEN`. Add the deploy public key to the account's `authorized_keys`. Set environment protection rules if manual approvals are desired. Code on `dev` and its workflows runs with deployment access.

## 3. Deploy and verify

Before merging, verify the PR CI results: the container job builds the API image, tests rollout failure handling, and starts the production API Compose configuration with a CI-only disposable PostgreSQL service. These checks do not connect to the VPS or GHCR. Merge this configuration into `dev` after configuring the instance and secrets. Watch **Actions → Deploy dev**. The first successful run creates `~/.dinevina/current`; the API health endpoint `http://YOUR_HOST:8080/api/health` should respond successfully. The frontend is deployed separately on Vercel. The first API-only rollout stops and removes the former web container, then serves the API on the same host port. Configure a trusted TLS reverse proxy and domain separately before using HTTPS. The API authenticates accounts against the database using password verification and signed sessions; raw demo actor headers are rejected. Configure `AUTH_SECRET_KEY`, HTTPS, and email delivery for account verification and password reset. Signing out clears the browser session but does not revoke an already issued bearer token; password reset revokes existing sessions.

An older queued run is skipped if `dev` has newer backend or deployment changes; frontend-only changes do not cancel a pending backend rollout. A later push during deployment will be processed by a subsequent run. GitHub Actions concurrency can replace an older pending run with the newest; only the latest queued commit needs to deploy.

## Operations and recovery

- For interactive access and read-only resource checks, see [SSH access to the dev EC2 instance](aws-ec2-ssh.md).
- `~/.dinevina/current` identifies the last healthy SHA; release-specific Compose files are in `~/.dinevina/releases/`. Logs: `docker compose --project-name dinevina-dev --env-file ~/.dinevina/.env -f ~/.dinevina/releases/$(cat ~/.dinevina/current)/compose.prod.yaml logs` with `IMAGE_REPOSITORY` set to the lower-case GitHub `owner/repo` and `IMAGE_TAG` set to the current SHA in the shell.
- Rollout pulls before changing services and automatically attempts to restore the previous release when health checks fail. A failure before the first successful release stops the app services. Check Actions output and VPS logs if rollback itself fails. To manually restore, set `IMAGE_REPOSITORY` and `IMAGE_TAG` to a retained earlier SHA, then run `docker compose --project-name dinevina-dev --env-file ~/.dinevina/.env -f ~/.dinevina/releases/$IMAGE_TAG/compose.prod.yaml up -d --wait --no-deps api` (include `web` if the old release needs it); after successful verification update `~/.dinevina/current` to that SHA. Coordinate with any running Actions job first.
- Image rollback does **not** roll back database schema or data. Maintain compatibility with the previous release and arrange tested backups and migration procedures before schema changes. Never run `docker compose down -v` unless intentionally deleting data.
- Validate on the real VPS: deploy twice, test a deliberately unhealthy release in a safe test environment and confirm rollback, verify the GCP tunnel reconnects after a Docker restart, and confirm only the intended API port is reachable. This is not a substitute for automated backups.

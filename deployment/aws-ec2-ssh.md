# SSH access to the dev EC2 instance

The dev API currently runs on EC2 instance `dinevina-dev` (`i-018f8e1d9320f63d0`) in `ap-southeast-2` (Sydney). Its current public IP is `15.134.77.76` and the deployment account is `dinevina`. Check the EC2 console for the current address if it changes.

## Prerequisites

- An authorized SSH private key for the `dinevina` account. Ask the instance administrator to provision access; do not commit or share private keys. The example below assumes the key is stored locally as `~/.ssh/dinevina-dev-deploy` with `chmod 600 ~/.ssh/dinevina-dev-deploy`.
- Network access to port 22 from your current address, permitted by the instance security group.
- A verified SSH host key. Obtain the instance's host-key fingerprint from an administrator or another trusted channel. Compare it with the fingerprint of the host key you receive before adding the verified key to `~/.ssh/dinevina-dev-known-hosts`. Do not blindly trust `ssh-keyscan` output.

For example, inspect a key received over a trusted channel with `ssh-keygen -lf <host-key-file>`; after verifying the fingerprint, put the corresponding known-hosts entry in `~/.ssh/dinevina-dev-known-hosts`. The entry must use the IP or hostname you connect to.

## Connect

Add this entry to your local `~/.ssh/config`, adjusting the host, key paths, or user if your access differs:

```sshconfig
Host dinevina-dev
    HostName 15.134.77.76
    User dinevina
    IdentityFile ~/.ssh/dinevina-dev-deploy
    IdentitiesOnly yes
    UserKnownHostsFile ~/.ssh/dinevina-dev-known-hosts
    StrictHostKeyChecking yes
```

Then run `ssh dinevina-dev`. If the host key changes, stop and verify the new fingerprint with the administrator before updating the known-hosts entry. A `Permission denied (publickey)` response means the server rejected the key for that user; check the account and ask the administrator to verify authorization. A timeout may indicate network or security-group restrictions.

## Check memory

On the instance, `free -m` shows system memory in MiB. The `available` column estimates memory available to applications, including reclaimable cache. Use `docker stats --no-stream` to inspect container memory, or target the API container:

```bash
docker ps --format 'table {{.Names}}\t{{.Image}}'
docker stats --no-stream dinevina-dev-api-1
```

Container names may change with the Compose project; use `docker ps` to find the current name. Docker access requires the appropriate permissions and Docker group membership grants root-equivalent access. These values are snapshots and vary with workload.

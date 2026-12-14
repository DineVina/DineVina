#!/usr/bin/env python3
"""Build and smoke-test a Compose stack in an isolated Podman project."""

import os
from pathlib import Path
import socket
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
import uuid

import yaml

ROOT = Path(__file__).resolve().parents[1]
source = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else ROOT / "deployment/compose.prod.yaml"
if len(sys.argv) == 1 and not source.exists():
    source = ROOT / "compose.yaml"
project = "dinevina-smoke-" + uuid.uuid4().hex[:12]
env = dict(os.environ, POSTGRES_DB="dinevina", POSTGRES_USER="dinevina",
           POSTGRES_PASSWORD="disposabletest", DATABASE_URL="postgresql://dinevina:disposabletest@db:5432/dinevina")

with socket.socket() as sock:
    sock.bind(("127.0.0.1", 0))
    port = sock.getsockname()[1]

with tempfile.TemporaryDirectory(prefix="dinevina-podman-smoke-") as temp:
    config = yaml.safe_load(source.read_text())
    for name in ("api", "web"):
        service = config["services"][name]
        service["build"] = {"context": str(ROOT), "dockerfile": f"Dockerfile.{name}"}
        service["image"] = f"localhost/{project}-{name}:test"
        service.pop("ports", None)
    config["services"]["web"]["ports"] = [f"127.0.0.1:{port}:80"]
    compose_file = Path(temp) / "compose.yaml"
    compose_file.write_text(yaml.safe_dump(config, sort_keys=False))
    command = ["podman-compose", "-p", project, "-f", str(compose_file)]
    try:
        subprocess.run(command + ["up", "-d", "--build"], env=env, check=True, timeout=240)
        deadline = time.monotonic() + 120
        while time.monotonic() < deadline:
            try:
                with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/health", timeout=3) as response:
                    if response.status == 200:
                        print(f"Smoke test passed using {source}", flush=True)
                        break
            except (OSError, urllib.error.URLError):
                time.sleep(2)
        else:
            raise RuntimeError("The web proxy did not serve a healthy API within 120 seconds")
    except Exception:
        subprocess.run(command + ["logs", "--no-color"], env=env, check=False)
        raise
    finally:
        try:
            subprocess.run(command + ["down", "-v"], env=env, check=True)
        finally:
            for name in ("api", "web"):
                subprocess.run(["podman", "image", "untag", f"localhost/{project}-{name}:test"], check=False)

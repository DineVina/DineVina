"""Run nginx-sites.conf in a container and check assets across a release."""

import os
import re
import shutil
import subprocess
import tempfile
import time
import unittest
from pathlib import Path


HERE = Path(__file__).resolve().parent
IMAGE = "nginx:1.27-alpine"
PORTALS = {
    "web": "dinevina.duckdns.org",
    "partner": "dinevina-partner.duckdns.org",
    "admin": "dinevina-admin.duckdns.org",
}
CERT_NAMES = [*PORTALS.values(), "dinevina-demo.duckdns.org"]


def docker_available() -> bool:
    return bool(shutil.which("docker")) and subprocess.run(
        ["docker", "info"], capture_output=True
    ).returncode == 0


@unittest.skipUnless(docker_available() or os.environ.get("CI"), "Docker is not available")
class NginxAssetTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        tmp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(tmp.cleanup)
        root = Path(tmp.name)
        root.chmod(0o755)

        subprocess.run(
            ["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1",
             "-subj", "/CN=localhost", "-keyout", root / "privkey.pem", "-out", root / "fullchain.pem"],
            check=True, capture_output=True,
        )
        (root / "privkey.pem").chmod(0o644)
        for name in CERT_NAMES:
            cert_dir = root / "live" / name
            cert_dir.mkdir(parents=True)
            for pem in ("privkey.pem", "fullchain.pem"):
                shutil.copy(root / pem, cert_dir / pem)

        for app in PORTALS:
            for suffix, release in (("", "current"), (".prev", "previous")):
                bundle = root / "www" / f"dinevina-{app}{suffix}"
                (bundle / "assets").mkdir(parents=True)
                (bundle / "index.html").write_text(f"{app} {release} index")
                (bundle / "assets" / f"{app}-{release}.js").write_text(f"{app} {release} chunk")
                (bundle / "assets" / "shared.js").write_text(f"{app} {release} shared")

        # Docker hosts without IPv6 cannot bind the [::] listeners.
        config = (HERE / "nginx-sites.conf").read_text(encoding="utf-8")
        (root / "default.conf").write_text(re.sub(r"(?m)^\s*listen \[::\]:.*\n", "", config), encoding="utf-8")

        cls.container = subprocess.check_output(
            ["docker", "run", "-d",
             "-v", f"{root / 'default.conf'}:/etc/nginx/conf.d/default.conf:ro",
             "-v", f"{root / 'live'}:/etc/letsencrypt/live:ro",
             "-v", f"{root / 'www'}:/var/www:ro", IMAGE],
            text=True,
        ).strip()
        cls.addClassCleanup(subprocess.run, ["docker", "rm", "-f", cls.container], capture_output=True)
        for _ in range(50):
            if cls.fetch("web", "/")[0] == 200:
                return
            time.sleep(0.2)
        logs = subprocess.run(["docker", "logs", cls.container], capture_output=True, text=True)
        raise RuntimeError(f"Nginx did not start: {logs.stdout}{logs.stderr}")

    @classmethod
    def fetch(cls, app, path):
        host = PORTALS[app]
        result = subprocess.run(
            ["docker", "exec", cls.container, "curl", "-ski",
             "--resolve", f"{host}:443:127.0.0.1", f"https://{host}{path}"],
            capture_output=True, text=True,
        )
        head, _, body = result.stdout.replace("\r\n", "\n").partition("\n\n")
        status = re.match(r"HTTP/\S+ (\d+)", head)
        return int(status[1]) if status else 0, head.lower(), body

    def test_current_and_previous_assets_are_served(self):
        for app in PORTALS:
            for release in ("current", "previous"):
                with self.subTest(app=app, release=release):
                    status, headers, body = self.fetch(app, f"/assets/{app}-{release}.js")
                    self.assertEqual(status, 200)
                    self.assertEqual(body, f"{app} {release} chunk")
                    self.assertIn("immutable", headers)

    def test_current_release_takes_precedence(self):
        for app in PORTALS:
            with self.subTest(app=app):
                self.assertEqual(self.fetch(app, "/assets/shared.js")[2], f"{app} current shared")

    def test_missing_and_cross_portal_assets_return_404(self):
        for app, path in (("web", "/assets/none.js"), ("web", "/assets/admin-previous.js"),
                          ("partner", "/assets/web-current.js"), ("admin", "/assets/partner-previous.js")):
            with self.subTest(app=app, path=path):
                status, headers, _ = self.fetch(app, path)
                self.assertEqual(status, 404)
                self.assertNotIn("immutable", headers)

    def test_navigation_serves_current_html_with_revalidation(self):
        for app in PORTALS:
            for path in ("/", "/some/client/route"):
                with self.subTest(app=app, path=path):
                    status, headers, body = self.fetch(app, path)
                    self.assertEqual((status, body), (200, f"{app} current index"))
                    self.assertIn("cache-control: no-cache", headers)

    def test_restricted_api_routes_stay_blocked(self):
        for app, path in (("web", "/api/admin/x"), ("web", "/api/partner/x"),
                          ("partner", "/api/admin/x"), ("admin", "/api/partner/x")):
            with self.subTest(app=app, path=path):
                self.assertEqual(self.fetch(app, path)[0], 403)


if __name__ == "__main__":
    unittest.main()

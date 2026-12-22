"""Exercise traffic switch and failure handling without a Docker daemon."""
import os
import pathlib
import subprocess
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[2]
SHA = "b" * 40
OLD = "a" * 40


class RolloutTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        base = pathlib.Path(self.tmp.name)
        self.home = base / "home"
        self.root = self.home / ".dinevina"
        (self.root / "traffic").mkdir(parents=True)
        incoming = self.root / "incoming" / SHA
        incoming.mkdir(parents=True)
        (incoming / "compose.slot.yaml").write_text((ROOT / "deployment/traffic/compose.slot.yaml").read_text())
        old = self.root / "releases" / OLD
        old.mkdir(parents=True)
        (old / "compose.prod.yaml").write_text("services: {}\n")
        (self.root / "current").write_text(OLD + "\n")
        (self.root / "traffic/legacy.sha").write_text(OLD + "\n")
        (self.root / ".env").write_text("ignored=1\n")
        self.config = self.root / "traffic/default.conf"
        self.config.write_text("    proxy_pass http://127.0.0.1:8080;\n    add_header X-DineVina-Upstream 8080 always;\n")
        self.log = base / "log"
        bindir = base / "bin"
        bindir.mkdir()
        docker = bindir / "docker"
        docker.write_text('''#!/usr/bin/env bash
printf '%s\\n' "$*" >> "$MOCK_LOG"
if [[ "$1" == login ]]; then cat >/dev/null; printf token > "$DOCKER_CONFIG/config.json"; fi
if [[ "$*" == *" ${FAIL_DOCKER:-never}"* ]]; then exit 1; fi
''')
        docker.chmod(0o755)
        curl = bindir / "curl"
        curl.write_text(r'''#!/usr/bin/env bash
printf 'curl %s\n' "$*" >> "$MOCK_LOG"
headers=''
while (( $# )); do
  if [[ "$1" == -D ]]; then headers=$2; shift 2; else url=$1; shift; fi
done
if [[ "$url" == *"127.0.0.1:18081"* && "${FAIL_CANDIDATE:-0}" == 1 ]]; then exit 1; fi
if [[ -n "$headers" ]]; then
  port=$(sed -n 's/.*proxy_pass http:\/\/127.0.0.1:\([0-9]*\);/\1/p' "$HOME/.dinevina/traffic/default.conf")
  if [[ "$port" != 8080 && "${FAIL_PUBLIC:-0}" == 1 ]]; then exit 1; fi
  printf 'X-DineVina-Upstream: %s\r\n' "$port" > "$headers"
fi
''')
        curl.chmod(0o755)
        self.env = dict(os.environ, HOME=str(self.home), PATH=f"{bindir}:{os.environ['PATH']}",
                        MOCK_LOG=str(self.log), DINEVINA_DRAIN_SECONDS="0")

    def run_rollout(self):
        return subprocess.run(["bash", str(ROOT / "deployment/rollout.sh"), "example/repo", SHA],
                              env=self.env, capture_output=True, text=True, check=False)

    def test_switch_checks_health_before_stopping_old_backend(self):
        result = self.run_rollout()
        self.assertEqual(result.returncode, 0, result.stderr)
        lines = self.log.read_text().splitlines()
        candidate = next(i for i, line in enumerate(lines) if "127.0.0.1:18081/api/health" in line)
        reload = next(i for i, line in enumerate(lines) if "nginx -s reload" in line)
        public = max(i for i, line in enumerate(lines) if "https://dinevina.duckdns.org/api/health" in line)
        stopped = next(i for i, line in enumerate(lines) if " stop api" in line)
        self.assertLess(candidate, reload)
        self.assertLess(reload, public)
        self.assertLess(public, stopped)
        self.assertEqual((self.root / "current").read_text().strip(), SHA)
        self.assertIn('127.0.0.1:18081', self.config.read_text())
        self.assertTrue((self.root / 'traffic/previous.conf.bak').exists())
        self.assertFalse((self.root / 'traffic/previous.conf').exists())

    def test_second_rollout_switches_to_other_slot(self):
        self.assertEqual(self.run_rollout().returncode, 0)
        next_sha = "c" * 40
        incoming = self.root / "incoming" / next_sha
        incoming.mkdir(parents=True)
        (incoming / "compose.slot.yaml").write_text((ROOT / "deployment/traffic/compose.slot.yaml").read_text())
        result = subprocess.run(["bash", str(ROOT / "deployment/rollout.sh"), "example/repo", next_sha],
                                env=self.env, capture_output=True, text=True, check=False)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('127.0.0.1:18082', self.config.read_text())
        self.assertEqual((self.root / 'current').read_text().strip(), next_sha)
        self.assertIn('dinevina-blue', self.log.read_text())

    def test_slot_configuration_preserves_api_environment(self):
        base = (ROOT / 'deployment/compose.prod.yaml').read_text()
        expected = base.replace('${WEB_PORT:-8080}:8000', '127.0.0.1:${SLOT_PORT:?SLOT_PORT is required}:8000')
        expected += '\nnetworks:\n  default:\n    external: true\n    name: dinevina-dev_default\n'
        self.assertEqual((ROOT / 'deployment/traffic/compose.slot.yaml').read_text(), expected)

    def test_registry_credentials_are_removed(self):
        result = subprocess.run(["bash", str(ROOT / "deployment/rollout.sh"), "example/repo", SHA, "example"],
                                input="private-token", env=self.env, capture_output=True, text=True, check=False)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertFalse(list(self.root.glob('registry.*')))
        self.assertNotIn('private-token', result.stdout + result.stderr + self.log.read_text())

    def test_unhealthy_candidate_preserves_old_backend(self):
        self.env['FAIL_CANDIDATE'] = '1'
        self.assertNotEqual(self.run_rollout().returncode, 0)
        self.assertIn('127.0.0.1:8080', self.config.read_text())
        self.assertNotIn(' stop api', self.log.read_text())
        self.assertEqual((self.root / 'current').read_text().strip(), OLD)

    def test_failed_public_health_restores_proxy_and_keeps_old(self):
        self.env['FAIL_PUBLIC'] = '1'
        self.assertNotEqual(self.run_rollout().returncode, 0)
        self.assertIn('127.0.0.1:8080', self.config.read_text())
        self.assertEqual(self.log.read_text().count('nginx -s reload'), 2)
        self.assertNotIn(' stop api', self.log.read_text())

    def test_migration_failure_does_not_start_candidate(self):
        self.env['FAIL_DOCKER'] = 'run'
        self.assertNotEqual(self.run_rollout().returncode, 0)
        self.assertNotIn(' up -d', self.log.read_text())
        self.assertIn('127.0.0.1:8080', self.config.read_text())


if __name__ == '__main__':
    unittest.main()

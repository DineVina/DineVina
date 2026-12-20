"""Exercise rollout state transitions without credentials or a Docker daemon."""

import os
import pathlib
import subprocess
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[2]
ROLLOUT = ROOT / "deployment" / "rollout.sh"
COMPOSE = ROOT / "deployment" / "compose.prod.yaml"
FIRST = "a" * 40
SECOND = "b" * 40


class RolloutTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        root = pathlib.Path(self.temp.name)
        self.home = root / "home"
        self.home.mkdir()
        self.state = self.home / ".dinevina"
        self.state.mkdir()
        (self.state / ".env").write_text("test=only\n")
        self.log = root / "docker.log"
        bindir = root / "bin"
        bindir.mkdir()
        docker = bindir / "docker"
        docker.write_text(
            '#!/usr/bin/env bash\n'
            'printf "%s %s\\n" "$IMAGE_TAG" "$*" >> "$MOCK_LOG"\n'
            'if [[ "$1" == login ]]; then\n'
            '  cat >/dev/null\n'
            '  printf "%s" "$DOCKER_CONFIG" > "$MOCK_LOGIN_DIR"\n'
            '  printf "temporary credentials" > "$DOCKER_CONFIG/config.json"\n'
            '  [[ "${FAIL_LOGIN:-0}" != 1 ]]\n'
            '  exit\n'
            'fi\n'
            'if [[ "$*" == *"config --services"* && "${OLD_WEB_TAG:-none}" == "$IMAGE_TAG" ]]; then printf "web\\napi\\ndb\\n"; fi\n'
            'if [[ "$IMAGE_TAG" == "$FAIL_TAG" && "$*" == *" $FAIL_COMMAND"* ]]; then exit 1; fi\n'
        )
        docker.chmod(0o755)
        self.env = dict(os.environ, HOME=str(self.home), PATH=f"{bindir}:{os.environ['PATH']}",
                        MOCK_LOG=str(self.log), MOCK_LOGIN_DIR=str(root / "login-dir"),
                        FAIL_TAG="none", FAIL_COMMAND="none")
        for sha in (FIRST, SECOND):
            incoming = self.state / "incoming" / sha
            incoming.mkdir(parents=True)
            (incoming / "compose.prod.yaml").write_text(COMPOSE.read_text())

    def rollout(self, sha, registry_user=None):
        args = ["bash", str(ROLLOUT), "example/repo", sha]
        if registry_user:
            args.append(registry_user)
        return subprocess.run(args, input="test-token", env=self.env,
                              capture_output=True, text=True, check=False)

    def test_temporary_registry_credentials_are_removed(self):
        result = self.rollout(FIRST, "example")
        self.assertEqual(result.returncode, 0, result.stderr)
        login_dir = pathlib.Path(self.env["MOCK_LOGIN_DIR"]).read_text()
        self.assertFalse(pathlib.Path(login_dir).exists())
        self.assertNotIn("test-token", result.stdout + result.stderr + self.log.read_text())

    def test_failed_login_cleans_credentials_before_changing_containers(self):
        self.env["FAIL_LOGIN"] = "1"
        result = self.rollout(FIRST, "example")
        self.assertNotEqual(result.returncode, 0)
        login_dir = pathlib.Path(self.env["MOCK_LOGIN_DIR"]).read_text()
        self.assertFalse(pathlib.Path(login_dir).exists())
        self.assertNotIn(" compose ", self.log.read_text())

    def test_failed_rollout_also_cleans_registry_credentials(self):
        self.env.update(FAIL_TAG=FIRST, FAIL_COMMAND="up")
        result = self.rollout(FIRST, "example")
        self.assertNotEqual(result.returncode, 0)
        login_dir = pathlib.Path(self.env["MOCK_LOGIN_DIR"]).read_text()
        self.assertFalse(pathlib.Path(login_dir).exists())
        self.assertIn(" stop api", self.log.read_text())

    def test_failed_rollout_restores_last_successful_release(self):
        self.assertEqual(self.rollout(FIRST).returncode, 0)
        self.env.update(FAIL_TAG=SECOND, FAIL_COMMAND="up")
        result = self.rollout(SECOND)
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual((self.state / "current").read_text().strip(), FIRST)
        lines = self.log.read_text().splitlines()
        self.assertTrue(any(line.startswith(FIRST) and " up -d --wait" in line for line in lines[3:]))

    def test_rollback_does_not_start_legacy_database(self):
        self.assertEqual(self.rollout(FIRST).returncode, 0)
        self.env.update(FAIL_TAG=SECOND, FAIL_COMMAND="up")
        self.assertNotEqual(self.rollout(SECOND).returncode, 0)
        lines = self.log.read_text().splitlines()
        rollback = [line for line in lines if line.startswith(FIRST) and " up -d --wait" in line][-1]
        self.assertIn("--no-deps api", rollback)
        self.assertNotIn(" db", rollback)

    def test_migration_failure_leaves_running_release_untouched(self):
        self.assertEqual(self.rollout(FIRST).returncode, 0)
        self.env.update(FAIL_TAG=SECOND, FAIL_COMMAND="run")
        result = self.rollout(SECOND)
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual((self.state / "current").read_text().strip(), FIRST)
        lines = self.log.read_text().splitlines()
        self.assertFalse(any(line.startswith(SECOND) and " up " in line for line in lines))

    def test_failed_pull_leaves_running_release_unchanged(self):
        self.assertEqual(self.rollout(FIRST).returncode, 0)
        self.env.update(FAIL_TAG=SECOND, FAIL_COMMAND="pull")
        self.assertNotEqual(self.rollout(SECOND).returncode, 0)
        self.assertEqual((self.state / "current").read_text().strip(), FIRST)
        lines = self.log.read_text().splitlines()
        self.assertFalse(any(line.startswith(SECOND) and " up " in line for line in lines))

    def test_web_port_transition_rolls_back_after_api_failure(self):
        self.assertEqual(self.rollout(FIRST).returncode, 0)
        self.env.update(OLD_WEB_TAG=FIRST, FAIL_TAG=SECOND, FAIL_COMMAND="up")
        result = self.rollout(SECOND)
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual((self.state / "current").read_text().strip(), FIRST)
        lines = self.log.read_text().splitlines()
        stopped = next(i for i, line in enumerate(lines) if line.startswith(FIRST) and " stop web" in line)
        attempted = next(i for i, line in enumerate(lines) if line.startswith(SECOND) and " up -d --wait" in line)
        restored = next(i for i, line in enumerate(lines[attempted + 1:], attempted + 1)
                        if line.startswith(FIRST) and " up -d --wait" in line)
        self.assertLess(stopped, attempted)
        self.assertGreater(restored, attempted)

    def test_first_rollout_failure_stops_application(self):
        self.env.update(FAIL_TAG=FIRST, FAIL_COMMAND="up")
        self.assertNotEqual(self.rollout(FIRST).returncode, 0)
        self.assertFalse((self.state / "current").exists())
        self.assertIn(" stop api", self.log.read_text())


if __name__ == "__main__":
    unittest.main()

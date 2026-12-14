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
            'if [[ "$IMAGE_TAG" == "$FAIL_TAG" && "$*" == *" $FAIL_COMMAND"* ]]; then exit 1; fi\n'
        )
        docker.chmod(0o755)
        self.env = dict(os.environ, HOME=str(self.home), PATH=f"{bindir}:{os.environ['PATH']}",
                        MOCK_LOG=str(self.log), FAIL_TAG="none", FAIL_COMMAND="none")
        for sha in (FIRST, SECOND):
            incoming = self.state / "incoming" / sha
            incoming.mkdir(parents=True)
            (incoming / "compose.prod.yaml").write_text(COMPOSE.read_text())

    def rollout(self, sha):
        return subprocess.run(["bash", str(ROLLOUT), "example/repo", sha],
                              env=self.env, capture_output=True, text=True, check=False)

    def test_failed_rollout_restores_last_successful_release(self):
        self.assertEqual(self.rollout(FIRST).returncode, 0)
        self.env.update(FAIL_TAG=SECOND, FAIL_COMMAND="up")
        result = self.rollout(SECOND)
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual((self.state / "current").read_text().strip(), FIRST)
        lines = self.log.read_text().splitlines()
        self.assertTrue(any(line.startswith(FIRST) and " up -d --wait" in line for line in lines[3:]))

    def test_failed_pull_leaves_running_release_unchanged(self):
        self.assertEqual(self.rollout(FIRST).returncode, 0)
        self.env.update(FAIL_TAG=SECOND, FAIL_COMMAND="pull")
        self.assertNotEqual(self.rollout(SECOND).returncode, 0)
        self.assertEqual((self.state / "current").read_text().strip(), FIRST)
        lines = self.log.read_text().splitlines()
        self.assertFalse(any(line.startswith(SECOND) and " up " in line for line in lines))

    def test_first_rollout_failure_stops_application(self):
        self.env.update(FAIL_TAG=FIRST, FAIL_COMMAND="up")
        self.assertNotEqual(self.rollout(FIRST).returncode, 0)
        self.assertFalse((self.state / "current").exists())
        self.assertIn(" stop web api", self.log.read_text())


if __name__ == "__main__":
    unittest.main()

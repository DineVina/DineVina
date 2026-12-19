import json
import subprocess
import tempfile
import unittest
from pathlib import Path


REPO_ROOT = Path(__file__).resolve().parents[2]
BUILD_SCRIPT = REPO_ROOT / "scripts" / "gcp" / "build-changed-apps.sh"


def run_git(cwd: Path, *args: str) -> str:
    return subprocess.check_output(["git", *args], cwd=cwd, text=True).strip()


class SelectiveBuildTests(unittest.TestCase):
    def _init_repo(self, root: Path) -> str:
        run_git(root, "init")
        run_git(root, "config", "user.name", "Test Runner")
        run_git(root, "config", "user.email", "test@example.com")

        (root / "scripts" / "gcp").mkdir(parents=True)
        target_script = root / "scripts" / "gcp" / "build-changed-apps.sh"
        target_script.write_text(BUILD_SCRIPT.read_text(encoding="utf-8"), encoding="utf-8")
        target_script.chmod(0o755)

        (root / "packages" / "shared" / "src").mkdir(parents=True)
        (root / "packages" / "shared" / "src" / "index.ts").write_text("export const x = 1\n", encoding="utf-8")

        for app in ("web", "partner", "admin"):
            app_dir = root / "apps" / app
            (app_dir / "src").mkdir(parents=True)
            (app_dir / "src" / "App.tsx").write_text(f"export const app = '{app}'\n", encoding="utf-8")
            (app_dir / "vercel.json").write_text(
                (REPO_ROOT / "apps" / app / "vercel.json").read_text(encoding="utf-8"),
                encoding="utf-8",
            )

        run_git(root, "add", ".")
        run_git(root, "commit", "-m", "init")
        return run_git(root, "rev-parse", "HEAD")

    def _run_dry_build(self, root: Path, prev_sha: str) -> tuple[list[str], list[str]]:
        out = subprocess.check_output(
            ["bash", "scripts/gcp/build-changed-apps.sh", "--prev-sha", prev_sha, "--dry-run"],
            cwd=root,
            text=True,
        )
        built = []
        skipped = []
        for line in out.splitlines():
            if line.startswith("[gcp-build] Built: "):
                val = line.split(": ", 1)[1].strip()
                built = [] if val == "none" else val.split()
            elif line.startswith("[gcp-build] Skipped: "):
                val = line.split(": ", 1)[1].strip()
                skipped = [] if val == "none" else val.split()
        return built, skipped

    def test_only_partner_builds_when_partner_changes(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            prev = self._init_repo(root)
            (root / "apps" / "partner" / "src" / "App.tsx").write_text("export const app = 'partner-v2'\n", encoding="utf-8")
            run_git(root, "add", ".")
            run_git(root, "commit", "-m", "update partner")

            built, skipped = self._run_dry_build(root, prev)
            self.assertEqual(built, ["partner"])
            self.assertEqual(skipped, ["web", "admin"])

    def test_only_admin_builds_when_admin_changes(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            prev = self._init_repo(root)
            (root / "apps" / "admin" / "src" / "App.tsx").write_text("export const app = 'admin-v2'\n", encoding="utf-8")
            run_git(root, "add", ".")
            run_git(root, "commit", "-m", "update admin")

            built, skipped = self._run_dry_build(root, prev)
            self.assertEqual(built, ["admin"])
            self.assertEqual(skipped, ["web", "partner"])

    def test_all_apps_rebuild_when_shared_changes(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            prev = self._init_repo(root)
            (root / "packages" / "shared" / "src" / "index.ts").write_text("export const x = 2\n", encoding="utf-8")
            run_git(root, "add", ".")
            run_git(root, "commit", "-m", "update shared")

            built, skipped = self._run_dry_build(root, prev)
            self.assertEqual(built, ["web", "partner", "admin"])
            self.assertEqual(skipped, [])

    def test_vercel_json_configs_keep_ignore_command(self) -> None:
        for app in ("web", "partner", "admin"):
            cfg = json.loads((REPO_ROOT / "apps" / app / "vercel.json").read_text(encoding="utf-8"))
            self.assertIn("ignoreCommand", cfg)
            self.assertIn("../../packages/shared", cfg["ignoreCommand"])


if __name__ == "__main__":
    unittest.main()

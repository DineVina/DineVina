import contextlib
import io
import json
import sys
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "monitoring"))
import availability_probe  # noqa: E402


class ProbeTests(unittest.TestCase):
    def serve(self, statuses):
        """Answer with each status in turn, then repeat the last one."""
        remaining = list(statuses)

        class Handler(BaseHTTPRequestHandler):
            def do_GET(self):
                self.send_response(remaining.pop(0) if len(remaining) > 1 else remaining[0])
                self.send_header("Content-Length", "0")
                self.end_headers()

            def log_message(self, *args):
                pass

        server = HTTPServer(("127.0.0.1", 0), Handler)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        return f"http://127.0.0.1:{server.server_port}/"

    def run_probe(self, *args):
        output = io.StringIO()
        with contextlib.redirect_stdout(output):
            code = availability_probe.main([*args, "--interval", "0.05", "--duration", "0.5", "--timeout", "2"])
        return code, json.loads(output.getvalue())

    def test_healthy_url_reports_no_outage(self):
        code, [result] = self.run_probe(self.serve([200]))
        self.assertEqual((code, result["failures"], result["outages_seconds"]), (0, 0, []))

    def test_recovered_outage_is_measured(self):
        url = self.serve([200, 502, 502, 200])
        code, [result] = self.run_probe(url)
        self.assertEqual((code, result["failures"], len(result["outages_seconds"])), (0, 2, 1))
        self.assertGreaterEqual(result["outages_seconds"][0], 0.1)

    def test_outage_over_the_limit_fails(self):
        code, _ = self.run_probe(self.serve([502, 502, 200]), "--max-outage", "0.05")
        self.assertEqual(code, 1)

    def test_url_still_down_fails_even_when_others_are_healthy(self):
        code, results = self.run_probe(self.serve([200]), self.serve([503]))
        self.assertEqual(code, 1)
        self.assertEqual([r["still_down"] for r in results], [False, True])


if __name__ == "__main__":
    unittest.main()

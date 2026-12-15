import contextlib
import io
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch


SCRIPT = Path(__file__).with_name('sync.py').read_text()


class Response:
    status = 200

    def __init__(self, body):
        self.body = body

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False

    def read(self):
        return self.body


class SyncTest(unittest.TestCase):
    def run_sync(self, root, pages):
        source = SCRIPT.replace("Path('/var/www/dinevina-failover')", f'Path({str(root)!r})')

        def fetch(url, timeout):
            return Response(pages[url.removeprefix('https://dinevina-web.vercel.app')])

        with patch('urllib.request.urlopen', side_effect=fetch), contextlib.redirect_stdout(io.StringIO()):
            exec(compile(source, 'sync.py', 'exec'), {})

    def test_mirrors_referenced_assets_before_publishing_index(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            pages = {
                '/': b'<html><script src="/assets/main-a.js"></script></html>',
                '/assets/main-a.js': b'"assets/lazy-b.js"',
                '/assets/lazy-b.js': b'content',
            }
            self.run_sync(root, pages)
            self.assertEqual((root / 'index.html').read_bytes(), pages['/'])
            self.assertEqual((root / 'assets/lazy-b.js').read_bytes(), b'content')

    def test_failed_download_keeps_previous_index(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / 'index.html').write_bytes(b'previous release')
            pages = {'/': b'<html><script src="/assets/missing.js"></script></html>'}
            with self.assertRaises(KeyError):
                self.run_sync(root, pages)
            self.assertEqual((root / 'index.html').read_bytes(), b'previous release')

    def test_keeps_previous_index_across_repeated_syncs(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / 'index.html').write_bytes(b'old release')
            pages = {
                '/': b'<html><script src="/assets/new.js"></script></html>',
                '/assets/new.js': b'new asset',
            }
            self.run_sync(root, pages)
            self.run_sync(root, pages)
            self.assertEqual((root / 'index.html').read_bytes(), pages['/'])
            self.assertEqual((root / 'previous-index.html').read_bytes(), b'old release')


if __name__ == '__main__':
    unittest.main()

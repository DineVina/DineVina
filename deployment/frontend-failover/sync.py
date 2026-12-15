#!/usr/bin/env python3
"""Mirror a complete Vite release from the public Vercel origin."""
import os
import re
import tempfile
import urllib.request
from pathlib import Path

ORIGIN = 'https://dinevina-web.vercel.app'
ROOT = Path('/var/www/dinevina-failover')
ASSET = re.compile(rb'(?:/|\./)?assets/[A-Za-z0-9_./-]+\.(?:js|css|svg|png|jpe?g|webp|woff2?)(?:\?[^"\'\s)]*)?')


def fetch(path):
    with urllib.request.urlopen(ORIGIN + path, timeout=20) as response:
        if response.status != 200:
            raise RuntimeError(f'{path}: HTTP {response.status}')
        return response.read()


def write_atomic(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, temp = tempfile.mkstemp(dir=path.parent, prefix='.sync-')
    try:
        with os.fdopen(fd, 'wb') as stream:
            stream.write(data)
        os.chmod(temp, 0o644)
        os.replace(temp, path)
    finally:
        if os.path.exists(temp):
            os.unlink(temp)


index = fetch('/')
if b'<html' not in index.lower():
    raise RuntimeError('Origin did not return HTML')
queue = list(ASSET.findall(index))
if not queue:
    raise RuntimeError('Origin HTML contains no Vite assets')
seen = set()
while queue:
    raw = queue.pop().split(b'?', 1)[0].lstrip(b'./')
    name = raw.decode('ascii')
    if name in seen:
        continue
    path = Path(name)
    if not name.startswith('assets/') or '..' in path.parts:
        raise RuntimeError('Invalid asset path')
    seen.add(name)
    data = fetch('/' + name)
    write_atomic(ROOT / path, data)
    if path.suffix in ('.js', '.css'):
        queue.extend(ASSET.findall(data))
if fetch('/') != index:
    raise RuntimeError('Origin changed during sync; keeping previous index')
current = ROOT / 'index.html'
if current.exists():
    previous = current.read_bytes()
    if previous != index:
        write_atomic(ROOT / 'previous-index.html', previous)
if not current.exists() or current.read_bytes() != index:
    write_atomic(current, index)
print(f'Synced frontend and {len(seen)} assets')

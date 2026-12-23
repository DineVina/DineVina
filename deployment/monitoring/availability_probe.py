#!/usr/bin/env python3
"""Poll URLs and report how long each one was unavailable.

A URL is available when it answers HTTP 200 within the timeout. Each outage runs
from the first failed check to the next successful one, so its precision is the
polling interval. Exits 1 when an outage reaches --max-outage seconds or is
still open when the probe ends.
"""

import argparse
import json
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor


def check(url, timeout):
    request = urllib.request.Request(url, headers={"User-Agent": "availability-probe"})
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return response.status == 200, f"HTTP {response.status}"
    except Exception as error:  # DNS, TLS, timeout and HTTP errors all mean unavailable
        return False, str(error) or type(error).__name__


def probe(url, duration, interval, timeout):
    start = time.monotonic()
    checks = failures = 0
    outages = []
    down_since = None
    last_error = None
    while True:
        began = time.monotonic()
        ok, detail = check(url, timeout)
        checks += 1
        if ok:
            if down_since is not None:
                outages.append(round(time.monotonic() - down_since, 2))
                down_since = None
        else:
            failures += 1
            last_error = detail
            if down_since is None:
                down_since = began
        next_check = began + interval
        if next_check - start > duration:
            break
        time.sleep(max(0, next_check - time.monotonic()))
    still_down = down_since is not None
    if still_down:
        outages.append(round(time.monotonic() - down_since, 2))
    return {
        "url": url,
        "checks": checks,
        "failures": failures,
        "outages_seconds": outages,
        "still_down": still_down,
        "last_error": last_error,
    }


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("urls", nargs="+")
    parser.add_argument("--duration", type=float, default=60, help="seconds to keep polling (default 60)")
    parser.add_argument("--interval", type=float, default=1, help="seconds between checks (default 1)")
    parser.add_argument("--timeout", type=float, default=10, help="seconds per request (default 10)")
    parser.add_argument("--max-outage", type=float, default=30, help="longest accepted outage (default 30)")
    args = parser.parse_args(argv)

    with ThreadPoolExecutor(len(args.urls)) as pool:
        results = list(pool.map(lambda url: probe(url, args.duration, args.interval, args.timeout), args.urls))
    print(json.dumps(results, indent=2))
    failed = any(r["still_down"] or max(r["outages_seconds"], default=0) >= args.max_outage for r in results)
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())

"""Public, unauthenticated probes. Do not follow the panel's redirect to login."""
import json
import time
from concurrent.futures import ThreadPoolExecutor
from http.client import HTTPException
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, HTTPRedirectHandler, build_opener

BASE = "https://api.denishack.pp.ua"


class Direct(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def check(path):
    start = time.monotonic()
    try:
        request = Request(BASE + path, headers={"User-Agent": "FluxStatus/1.1",
                                                "Cache-Control": "no-cache", "Accept": "text/html"})
        try:
            response = build_opener(Direct).open(request, timeout=12)
        except HTTPError as exc:
            response = exc
        with response:
            code = response.code
            if path == "/" and code == 303 and response.headers.get("Location") != "/login/":
                code = -2
            elif path == "/login/" and code == 200 and b'action="/login/password"' not in response.read(300000):
                code = -1
    except (OSError, HTTPException, ValueError):
        code = 0
    return [int(time.time()), code, round(1000 * (time.monotonic() - start))]


def probe(path):
    for attempt in range(3):
        sample = check(path)
        if sample[1] == (303 if path == "/" else 200) or attempt == 2:
            return sample
        time.sleep(10)


if __name__ == "__main__":
    path = Path("site/checks.json")
    history = json.loads(path.read_text()) if path.exists() else []
    with ThreadPoolExecutor(max_workers=2) as pool:
        login, panel = pool.map(probe, ("/login/", "/"))
    print("UTC timestamp, result, ms", login, panel)
    history = [row for row in history if row[0] > login[0] - 31 * 86400]
    # Original three-field rows describe login only.
    path.write_text(json.dumps(history + [login + panel], separators=(",", ":")) + "\n")

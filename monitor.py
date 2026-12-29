import json
import time
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen, HTTPRedirectHandler, build_opener

URL = "https://api.denishack.pp.ua/login/"


class Direct(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def check():
    start = time.monotonic()
    try:
        req = Request(URL, headers={"User-Agent": "FluxStatus/1.0", "Cache-Control": "no-cache"})
        with build_opener(Direct).open(req, timeout=12) as response:
            body = response.read(300000)
            code = response.status
            if code == 200 and b'action="/login/password"' not in body:
                code = -1
    except HTTPError as err:
        code = err.code
    except (OSError, ValueError):
        code = 0
    return [int(time.time()), code, round(1000 * (time.monotonic() - start))]


if __name__ == "__main__":
    path = Path("site/checks.json")
    history = json.loads(path.read_text()) if path.exists() else []
    for attempt in range(3):
        sample = check()
        if sample[1] == 200 or attempt == 2:
            break
        time.sleep(10)
    print("UTC timestamp, result, ms", sample)
    history = [row for row in history if row[0] > sample[0] - 31 * 86400]
    path.write_text(json.dumps(history + [sample], separators=(",", ":")) + "\n")

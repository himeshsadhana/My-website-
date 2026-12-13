#!/usr/bin/env python3
"""
NOCTURNE — local runner.

Serves the static site and reverse-proxies the three content APIs so the
browser sees them as same-origin (/api/, /api2/, /api3/).

Usage:  python3 run.py [port]      (default port 8080)
Then open:  http://localhost:8080
"""
import os
import sys
import urllib.request
import urllib.error
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.abspath(__file__))

# upstream base for each proxy prefix (trailing slash matters)
UPSTREAM = {
    "/api/": "https://api.souavzy.vip/api.php/provide/vod/",
    "/api2/": "https://lbapi9.com/api.php/provide/vod/",
    "/api3/": "https://apiyutu.com/api.php/provide/vod/",
}

UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/124.0 Safari/537.36")


class Handler(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def log_message(self, fmt, *args):
        sys.stderr.write("%s - %s\n" % (self.address_string(), fmt % args))

    def do_GET(self):
        if self._is_proxy():
            return self._proxy()
        return super().do_GET()

    def do_HEAD(self):
        if self._is_proxy():
            return self._proxy(head_only=True)
        return super().do_HEAD()

    def _is_proxy(self):
        return any(self.path.startswith(p) for p in UPSTREAM)

    def _proxy(self, head_only=False):
        prefix = next(p for p in UPSTREAM if self.path.startswith(p))
        target = UPSTREAM[prefix] + self.path[len(prefix):]
        req = urllib.request.Request(target, headers={
            "User-Agent": UA,
            "Accept": "application/json, text/plain, */*",
            "Referer": UPSTREAM[prefix],
        })
        try:
            with urllib.request.urlopen(req, timeout=25) as r:
                body = r.read()
                ctype = r.headers.get("Content-Type", "application/json; charset=utf-8")
            self.send_response(200)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            if not head_only:
                self.wfile.write(body)
        except Exception as e:  # noqa: BLE001
            msg = ('{"code":0,"msg":"proxy_error","detail":%s}'
                   % repr(str(e)).replace("'", '"')).encode()
            self.send_response(502)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(msg)))
            self.end_headers()
            if not head_only:
                self.wfile.write(msg)


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8080
    os.chdir(ROOT)
    srv = ThreadingHTTPServer(("0.0.0.0", port), Handler)
    print("NOCTURNE running ->  http://localhost:%d" % port, flush=True)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()

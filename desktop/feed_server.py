"""Serves the t3+ feeds to the T3 desktop app's custom frontend.

Loopback only. Serves exactly the three feed files from the feed folder, read-only,
with CORS for the desktop app's page and the local Vite dev server. The extension's
background worker used to fetch these; inside the desktop app the page fetches them.

    python feed_server.py   (T3PLUS_FEED_DIR, T3PLUS_FEED_PORT override the defaults)
"""
import os
import pathlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

FEED_DIR = pathlib.Path(os.environ.get("T3PLUS_FEED_DIR", pathlib.Path(__file__).with_name("feeds")))
PORT = int(os.environ.get("T3PLUS_FEED_PORT", "4379"))
FILES = frozenset({"t3plus.json", "t3plus-bots.json", "t3plus-home.json"})
ORIGINS = frozenset({"t3code://app", "http://127.0.0.1:5733", "http://localhost:5733"})


class Handler(BaseHTTPRequestHandler):
    server_version = "t3plus-feeds"
    sys_version = ""

    def cors(self):
        origin = self.headers.get("Origin")
        if origin in ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)
        elif origin is None:
            # The desktop app strips Origin from its window's requests to http(s) hosts
            # (apps/desktop/src/window/RemoteRequestHeaders.ts), yet Chromium still checks
            # CORS on the response. Browser pages always send Origin, so only that window
            # and non-browser clients (which ignore CORS anyway) get this.
            self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Vary", "Origin")

    def loopback_host(self):
        # A DNS-rebinding page reaches this port under its own domain name; refuse it.
        if self.headers.get("Host") in (f"127.0.0.1:{PORT}", f"localhost:{PORT}"):
            return True
        self.send_error(403)
        return False

    def do_OPTIONS(self):
        if not self.loopback_host():
            return
        self.send_response(204)
        self.cors()
        self.send_header("Access-Control-Allow-Methods", "GET")
        # Chromium's Private Network Access preflight for requests into loopback.
        self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Access-Control-Max-Age", "600")
        self.end_headers()

    def do_GET(self):
        if not self.loopback_host():
            return
        name = self.path.split("?", 1)[0].lstrip("/")
        if name not in FILES:
            self.send_error(404)
            return
        try:
            body = (FEED_DIR / name).read_bytes()
        except OSError:
            self.send_error(404)
            return
        self.send_response(200)
        self.cors()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_request(self, code="-", size="-"):
        self.log_message('"%s" %s %s', self.requestline, str(code), str(size))

    def log_message(self, fmt, *args):
        origin = self.headers.get("Origin") if self.headers else None
        allowed = "" if origin in ORIGINS or origin is None else " (no CORS)"
        super().log_message("origin %s%s: " + fmt, origin, allowed, *args)


if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()

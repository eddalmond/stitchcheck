#!/usr/bin/env python3
"""
Serve StitchCheck with revalidation headers.

Plain `python3 -m http.server` sends Last-Modified but no Cache-Control.
A phone that loaded the page once will happily reuse a cached core.js for
hours, and because the checker's behaviour IS the asset, a stale copy shows
a perfectly good pattern as "45 rows I couldn't check". That is worse than
an error: it looks like a real answer.

So: every response carries no-store-style revalidation headers. The browser
still gets its 304 when nothing changed, but it must ask.
"""
import functools
import http.server
import os
import sys

DIR = os.environ.get("STITCHCHECK_DIR", os.path.dirname(os.path.abspath(__file__)))
PORT = int(os.environ.get("STITCHCHECK_PORT", "8100"))


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-cache, must-revalidate")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()

    def log_message(self, fmt, *args):
        sys.stderr.write("%s - %s\n" % (self.address_string(), fmt % args))


Handler.extensions_map[".js"] = "application/javascript"

if __name__ == "__main__":
    http.server.ThreadingHTTPServer.allow_reuse_address = True
    srv = http.server.ThreadingHTTPServer(
        ("0.0.0.0", PORT),
        functools.partial(Handler, directory=DIR),
    )
    print("Serving %s on 0.0.0.0:%d" % (DIR, PORT))
    srv.serve_forever()

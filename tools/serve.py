"""Local preview server that behaves like GitHub Pages for clean URLs:
/research is served from research.html (python -m http.server can't do that).

    python3 tools/serve.py [port]
"""
import http.server
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def send_head(self):
        path, sep, query = self.path.partition("?")
        local = self.translate_path(path)
        if not os.path.exists(local) and os.path.exists(local + ".html"):
            self.path = path + ".html" + sep + query
        return super().send_head()

    def end_headers(self):
        # always serve fresh files while developing
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8787
    http.server.ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()

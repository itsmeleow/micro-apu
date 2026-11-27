"""Serve the working Studio files on loopback without browser caching."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class StudioHandler(SimpleHTTPRequestHandler):
    def send_head(self):
        # Always return current file contents, even after a conditional reload.
        for header in ("If-Modified-Since", "If-None-Match"):
            if header in self.headers:
                del self.headers[header]
        return super().send_head()

    def end_headers(self):
        self.send_header("Cache-Control", "no-store, max-age=0")
        super().end_headers()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8000)
    args = parser.parse_args()
    directory = Path(__file__).resolve().parents[1] / "web"
    handler = partial(StudioHandler, directory=str(directory))
    try:
        server = ThreadingHTTPServer(("127.0.0.1", args.port), handler)
    except OSError as error:
        parser.exit(1, f"Could not start Studio on port {args.port}: {error}\n"
                       "Stop the earlier server or choose make studio PORT=8001.\n")
    with server:
        print(f"MicroAPU Studio: http://127.0.0.1:{args.port}/", flush=True)
        print(f"Serving {directory} with caching disabled. Reload to see edits.", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()

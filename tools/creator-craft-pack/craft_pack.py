#!/usr/bin/env python3
"""Install the complete upstream Craft web distributions as an optional loopback pack."""
import argparse
import hashlib
import html
import http.server
import json
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import stat
import tempfile
import urllib.request
import urllib.parse
import zipfile

APPS = ("photocraft", "filmcraft", "lightcraft", "vectorcraft", "effectcraft",
        "designcraft", "wordcraft", "gridcraft", "deckcraft", "cadcraft", "pdfcraft")
ROOT = Path.home() / ".civweave" / "craft-pack"
MAX_ZIP = 512 * 1024 * 1024
MAX_UNPACKED = 2 * 1024 * 1024 * 1024
VERSION = re.compile(r"^v?[0-9][A-Za-z0-9._+-]{0,80}$")
SHA = re.compile(r"^[a-f0-9]{64}$")

def request(url):
    # API and release downloads are explicit operator actions, never editor jobs.
    headers = {"User-Agent": "Civweave-Craft-Pack/1", "Accept": "application/vnd.github+json"}
    return urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=60)

def discover(app):
    with request(f"https://api.github.com/repos/storytold/{app}/releases/latest") as response:
        data = json.load(response)
    tag = data["tag_name"]
    if data.get("draft") or data.get("prerelease") or not VERSION.fullmatch(tag):
        raise ValueError("Expected a published stable release.")
    assets = [a for a in data.get("assets", []) if re.fullmatch(
        re.escape(app) + r"-web-[A-Za-z0-9._+-]+\.zip", a["name"])]
    if len(assets) != 1:
        raise ValueError(f"{app}: no unique web distribution; inspect release manually.")
    asset = assets[0]
    digest = str(asset.get("digest") or "").removeprefix("sha256:")
    if not SHA.fullmatch(digest):
        raise ValueError(f"{app}: release has no verified SHA-256 asset digest; inspect manually.")
    row = {"app": app, "tag": tag, "name": asset["name"], "sha256": digest,
           "size": asset["size"], "repository": f"storytold/{app}"}
    validate(row)
    return row

def validate(row):
    app, tag, name, sha = (row.get(k, "") for k in ("app", "tag", "name", "sha256"))
    if app not in APPS or row.get("repository") != f"storytold/{app}" or not VERSION.fullmatch(tag):
        raise ValueError("Invalid release identity.")
    if not re.fullmatch(re.escape(app) + r"-web-[A-Za-z0-9._+-]+\.zip", name) or not SHA.fullmatch(sha):
        raise ValueError("Invalid archive name or digest.")
    if not isinstance(row.get("size"), int) or not 0 < row["size"] <= MAX_ZIP:
        raise ValueError("Archive exceeds the size limit.")
    return row

def extract(archive, target):
    """Preserve the complete distribution; reject traversal, links and ambiguous roots."""
    with zipfile.ZipFile(archive) as z:
        entries = z.infolist()
        if len(entries) > 20000 or sum(e.file_size for e in entries) > MAX_UNPACKED:
            raise ValueError("Archive exceeds extraction limit.")
        files = []
        seen = set()
        for e in entries:
            path = PurePosixPath(e.filename)
            if (path.is_absolute() or ".." in path.parts or "\\" in e.filename
                or any(":" in p for p in path.parts) or not path.parts
                or stat.S_ISLNK(e.external_attr >> 16)):
                raise ValueError("Unsafe archive entry.")
            key = str(path).casefold()
            if key in seen:
                raise ValueError("Duplicate archive path.")
            seen.add(key)
            if not e.is_dir():
                files.append((e, path))
        roots = [p.parent for _, p in files if p.name == "index.html" and len(p.parts) <= 2]
        if len(roots) != 1:
            raise ValueError("Expected one web app entry point.")
        root = roots[0]
        if not any(p.suffix == ".wasm" or ".part-" in p.name for _, p in files):
            raise ValueError("Expected actual WebAssembly runtime, not a placeholder.")
        for e, p in files:
            try:
                relative = p.relative_to(root)
            except ValueError as exc:
                raise ValueError("File outside app root.") from exc
            output = target.joinpath(*relative.parts)
            output.parent.mkdir(parents=True, exist_ok=True)
            with z.open(e) as src, output.open("xb") as dst:
                shutil.copyfileobj(src, dst)
    if not (target / "index.html").is_file():
        raise ValueError("Missing editor entry point.")

def install(row, root):
    row = validate(row)
    app = row["app"]
    root.mkdir(parents=True, exist_ok=True)
    # The caller has reviewed the lock. Only the exact release asset is fetched.
    url = f"https://github.com/storytold/{app}/releases/download/{urllib.parse.quote(row['tag'], safe='')}/{urllib.parse.quote(row['name'], safe='')}"
    with tempfile.TemporaryDirectory(prefix=".craft-install-", dir=root) as tmp:
        temp = Path(tmp)
        archive = temp / "release.zip"
        sha = hashlib.sha256()
        size = 0
        with request(url) as response, archive.open("wb") as out:
            while chunk := response.read(1024 * 1024):
                size += len(chunk)
                if size > row["size"] or size > MAX_ZIP:
                    raise ValueError("Unexpected download size.")
                sha.update(chunk)
                out.write(chunk)
        if size != row["size"] or sha.hexdigest() != row["sha256"]:
            raise ValueError("Release checksum mismatch; nothing installed.")
        site = temp / "site"
        site.mkdir()
        extract(archive, site)
        # Never replace a working installation implicitly. Different releases use
        # distinct paths, so saved project data and old binaries remain recoverable.
        name = f"{app}-{row['sha256'][:16]}"
        dest = root / name
        (site / ".civweave-release.json").write_text(json.dumps(row, indent=2), encoding="utf-8")
        if not dest.exists():
            site.rename(dest)
        elif json.loads((dest / ".civweave-release.json").read_text()) != row:
            raise ValueError("Existing installation identity differs.")
        return name

def installed(root):
    found = {}
    for p in sorted(root.iterdir()):
        receipt = p / ".civweave-release.json"
        if not p.is_dir() or p.is_symlink() or not receipt.is_file():
            continue
        try:
            row = validate(json.loads(receipt.read_text(encoding="utf-8")))
            if p.name != f"{row['app']}-{row['sha256'][:16]}" or not (p/"index.html").is_file():
                continue
            found.setdefault(row["app"], []).append((p.name, row))
        except (ValueError, OSError, KeyError, TypeError):
            continue
    return found

def serve(root, port):
    root.mkdir(parents=True, exist_ok=True)
    # This origin is separate from authenticated Civweave. No API, uploads,
    # filesystem writes or remote interfaces are exposed by the HTTP server.
    class Handler(http.server.SimpleHTTPRequestHandler):
        extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                          ".wasm": "application/wasm", ".js": "text/javascript",
                          ".mjs": "text/javascript", ".onnx": "application/octet-stream"}
        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=str(root), **kwargs)
        def list_directory(self, path):
            self.send_error(404)
        def do_HEAD(self):
            self.send_error(405)
        def do_GET(self):
            if self.headers.get("Host") != f"127.0.0.1:{port}":
                self.send_error(403); return
            path = urllib.parse.urlsplit(self.path).path
            if path == "/":
                rows = installed(root)
                links = "".join(
                    f'<li><strong>{html.escape(app)}</strong> ' +
                    (" ".join(f'<a href="/{html.escape(folder)}/">{html.escape(row["tag"])}</a>'
                              for folder, row in rows.get(app, [])) or "Not installed") + "</li>"
                    for app in APPS)
                body = ('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width">'
                        '<title>Civweave Full Craft Suite</title><style>body{background:#07111f;color:#f8f1df;font:18px system-ui;padding:2rem;max-width:65rem;margin:auto}a{color:#8af5d2}li{padding:12px;border-bottom:1px solid #ffffff25}</style>'
                        '<h1>Full Craft Suite</h1><p>Installed upstream editors run here on your device. Open files from Civweave, then Save or Export and import the result back into your project.</p><ul>'+links+'</ul>').encode()
                self.send_response(200); self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Content-Length", str(len(body))); self.end_headers(); self.wfile.write(body); return
            if path == "/craft-host.js":
                source = Path(__file__).with_name("craft_host.js").read_bytes()
                self.send_response(200); self.send_header("Content-Type", "text/javascript")
                self.send_header("Content-Length", str(len(source))); self.end_headers(); self.wfile.write(source); return
            if path == "/craft-host":
                app = urllib.parse.parse_qs(urllib.parse.urlsplit(self.path).query).get("app", [""])[0]
                versions = installed(root).get(app, [])
                if app not in ("wordcraft", "gridcraft", "deckcraft", "cadcraft", "filmcraft", "pdfcraft") or not versions:
                    self.send_error(404, "No installed editor with a documented host bridge."); return
                folder, _ = max(versions, key=lambda item: (root/item[0]).stat().st_mtime)
                # Redirect preserving the fragment client-side; the pairing
                # capability never appears in HTTP requests or server logs.
                self.send_response(302); self.send_header("Location", "/craft-host.html?app="+app+"&folder="+folder); self.end_headers(); return
            if path == "/craft-host.html":
                params = urllib.parse.parse_qs(urllib.parse.urlsplit(self.path).query)
                app, folder = params.get("app", [""])[0], params.get("folder", [""])[0]
                if folder not in {name for name, _ in installed(root).get(app, [])}:
                    self.send_error(404); return
                body = Path(__file__).with_name("craft_host.html").read_bytes()
                self.send_response(200); self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'unsafe-inline'; frame-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'")
                self.send_header("Content-Length", str(len(body))); self.end_headers(); self.wfile.write(body); return
            if path.startswith("/open/"):
                app = path.removeprefix("/open/").strip("/")
                versions = installed(root).get(app, [])
                if not versions:
                    self.send_error(404, "Install this Craft app first."); return
                # Multiple installed versions stay visible in the launcher. The
                # most recently installed version is used for the direct link.
                folder, _ = max(versions, key=lambda item: (root/item[0]).stat().st_mtime)
                self.send_response(302); self.send_header("Location", f"/{folder}/"); self.end_headers(); return
            folder = path.split("/")[1]
            allowed = {name for versions in installed(root).values() for name, _ in versions}
            if folder not in allowed or any(p in (".", "..") for p in urllib.parse.unquote(path).split("/")):
                self.send_error(404); return
            super().do_GET()
        def end_headers(self):
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Referrer-Policy", "no-referrer")
            self.send_header("Cache-Control", "no-cache")
            super().end_headers()
    print(f"Full Craft Suite: http://127.0.0.1:{port}/", flush=True)
    http.server.ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=ROOT)
    sub = parser.add_subparsers(dest="command", required=True)
    d = sub.add_parser("discover"); d.add_argument("apps", nargs="+", choices=APPS+("all",))
    d.add_argument("--lock", type=Path, default=Path("craft-releases.lock.json"))
    i = sub.add_parser("install"); i.add_argument("--lock", type=Path, default=Path("craft-releases.lock.json"))
    s = sub.add_parser("serve"); s.add_argument("--port", type=int, default=8765)
    args = parser.parse_args()
    if args.command == "discover":
        apps = APPS if "all" in args.apps else dict.fromkeys(args.apps)
        rows, failures = [], []
        for app in apps:
            try:
                row = discover(app); rows.append(row); print(app, row["tag"], row["sha256"], flush=True)
            except Exception as error:
                failures.append({"app":app,"error":str(error)}); print(app, str(error), flush=True)
        args.lock.write_text(json.dumps({"schema":"civweave.craft-release-lock.v1","apps":rows,"unavailable":failures},indent=2),encoding="utf-8")
        print("Review the release versions, licenses, security and hashes before running install.")
        if failures:
            raise SystemExit(2)
    elif args.command == "install":
        lock = json.loads(args.lock.read_text(encoding="utf-8"))
        if lock.get("schema") != "civweave.craft-release-lock.v1" or not lock.get("apps"):
            raise ValueError("Expected a reviewed release lock.")
        for row in lock["apps"]:
            print("Installed", install(row,args.root), flush=True)
    else:
        serve(args.root,args.port)

if __name__ == "__main__":
    main()

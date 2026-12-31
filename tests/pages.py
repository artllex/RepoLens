"""Exercise the actual page loader, without sending large request bursts to GitHub."""
from collections import Counter
import http.server
import json
from pathlib import Path
import tempfile
import threading
import time
from urllib.parse import urlparse, parse_qs
import zipfile

from firefox import Firefox, ROOT

hits = Counter()


class Handler(http.server.BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def do_GET(self):
        url = urlparse(self.path)
        if url.path != "/sample":
            self.send_error(404)
            return
        n = int(parse_qs(url.query).get("page", [1])[0])
        hits[n] += 1
        if n == 11 and hits[n] == 1:
            self.send_response(429)
            self.send_header("Retry-After","2")
            self.end_headers()
            return
        if n == 12 and hits[n] == 1:
            time.sleep(.8)
        nav = '<a rel="next">Next</a>' if n < 13 else ""
        rows = "".join(
          f'<li itemprop="owns"><h3><a itemprop="codeRepository" href="/sample/r{i}">r{i}</a>'
          '<span class="Label">Public</span></h3><a href="/topics/graphics">graphics</a></li>'
          for i in range((n-1)*30,n*30))
        body = (f'<div id="user-repositories-list"><ul data-filterable-for="your-repos-filter">{rows}</ul>'
                f'<div class="paginate-container">{nav}</div></div>').encode()
        self.send_response(200)
        self.send_header("Content-Type","text/html")
        self.send_header("Cache-Control","no-store")
        self.end_headers()
        try:
            self.wfile.write(body)
        except ConnectionError:
            pass


with tempfile.TemporaryDirectory() as temp, http.server.ThreadingHTTPServer(("127.0.0.1",0),Handler) as server:
    threading.Thread(target=server.serve_forever,daemon=True).start()
    output = Path(temp)/"pages.xpi"
    with zipfile.ZipFile(ROOT/"dist/RepoLens-generic.xpi") as src,zipfile.ZipFile(output,"w") as dest:
        for name in src.namelist():
            data = src.read(name)
            if name == "manifest.json":
                manifest = json.loads(data)
                manifest["content_scripts"][0]["matches"] = ["http://127.0.0.1/*"]
                data = json.dumps(manifest).encode()
            if name == "config.js":
                data += b'\nglobalThis.repoLensConfig.remote=async()=>({state:"missing"});'
            dest.writestr(name,data)
    with Firefox() as ff:
        ff.install(output)
        ff.open(f"http://127.0.0.1:{server.server_port}/sample?tab=repositories")
        wait, js = ff.wait, ff.js
        def click(label):
            js("document.querySelector('[aria-label=\"'+arguments[0]+'\"]').click()",label)
        wait("document.querySelector('#rl-toolbar')")
        click("Group repositories")
        wait("document.querySelector('[aria-label=\"Load more\"]')")
        assert js("return document.querySelectorAll('.rl-row').length")==300 and hits[11]==0
        js("document.getElementById('rl-settings').click()")
        click("Export public groups")
        assert js("return document.querySelector('.rl-transfer').innerText.includes('load all pages before exporting')")
        click("Close profile settings")
        assert not (Path(ff.temp.name)/"sample.repolens.json").exists()
        print("PASS: incomplete list cannot be exported")
        click("Load more")
        wait("document.querySelector('.rl-message').innerText.includes('rate limit')")
        assert hits[11]==1
        wait("document.querySelector('[aria-label=Retry]')")
        click("Retry")
        wait("document.querySelectorAll('.rl-row').length===330")
        click("Stop loading")
        time.sleep(1)
        assert js("return document.querySelectorAll('.rl-row').length")==330
        click("Load more")
        wait("document.querySelectorAll('.rl-row').length===390")
        assert js("return new Set([...document.querySelectorAll('.rl-name')].map(a=>a.pathname)).size")==390
        assert js("return document.querySelector('.rl-message').innerText")=='' and max(hits[n] for n in range(1,11))==1
        print("PASS: 300 automatic, 429 pause, explicit retry, stop, resume, 390 unique rows")
    server.shutdown()

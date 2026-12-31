"""Live RepoLens smoke test using only Python and a separate headless Firefox."""

import base64
import json
import os
from pathlib import Path
import socket
import subprocess
import tempfile
import time
from contextlib import suppress


ROOT = Path(__file__).resolve().parents[1]
URL = "https://github.com/artllex?tab=repositories"
FULL_PROFILE = """!new URL(location.href).searchParams.get('q') &&
    document.querySelectorAll('[data-rl-repo]').length > 0 &&
    document.querySelector('.rl-total')?.textContent.endsWith(' repos') &&
    !document.querySelector('.rl-total').textContent.includes('+') &&
    !document.querySelector('.rl-message').textContent"""
FIREFOX = os.environ.get("FIREFOX_BIN", r"C:\Program Files\Mozilla Firefox\firefox.exe")


class Firefox:
    """Run Marionette only on loopback in a disposable, signed-out profile."""

    def __init__(self, visible=False):
        self.proc = self.stream = self.sock = None
        self.seq = 0
        self.visible = visible

    def __enter__(self):
        self.temp = tempfile.TemporaryDirectory(prefix="repolens-test-")
        try:
            with socket.socket() as reserve:
                reserve.bind(("127.0.0.1", 0))
                port = reserve.getsockname()[1]
            prefs = {
                "marionette.port": port,
                "browser.shell.checkDefaultBrowser": False,
                "browser.startup.page": 0,
                "browser.startup.homepage_override.mstone": "ignore",
                "browser.aboutwelcome.enabled": False,
                "datareporting.policy.dataSubmissionEnabled": False,
                "signon.rememberSignons": False,
                "browser.tabs.warnOnClose": False,
            }
            if not self.visible:
                prefs.update({"browser.download.folderList": 2,
                              "browser.download.dir": self.temp.name,
                              "browser.download.useDownloadDir": True,
                              "browser.download.alwaysOpenPanel": False})
            Path(self.temp.name, "user.js").write_text(
                "".join(f'user_pref("{key}", {json.dumps(value)});\n' for key, value in prefs.items()),
                encoding="utf-8",
            )
            self.proc = subprocess.Popen(
                [FIREFOX, *([] if self.visible else ["-headless"]), "-no-remote", "-profile", self.temp.name,
                 "-marionette", "about:blank"],
                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
            )
            until = time.monotonic() + 40
            while True:
                try:
                    self.sock = socket.create_connection(("127.0.0.1", port), timeout=1)
                    break
                except OSError:
                    if self.proc.poll() is not None or time.monotonic() > until:
                        raise RuntimeError("Firefox failed to start Marionette")
                    time.sleep(0.1)
            self.sock.settimeout(60)
            self.stream = self.sock.makefile("rb")
            if self._read().get("marionetteProtocol") != 3:
                raise RuntimeError("Unsupported Marionette protocol")
            self._call("WebDriver:NewSession", capabilities={"alwaysMatch": {"pageLoadStrategy": "eager"}})
            self.resize(1440, 1050)
            return self
        except BaseException:
            self.__exit__(None, None, None)
            raise

    def __exit__(self, *_):
        if self.stream:
            with suppress(Exception):
                self.sock.settimeout(4)
                self._call("Marionette:Quit", flags=["eForceQuit"])
            self.stream.close()
        if self.sock:
            self.sock.close()
        if self.proc:
            try:
                self.proc.wait(timeout=12)
            except subprocess.TimeoutExpired:
                self.proc.kill()
                self.proc.wait(timeout=10)
        self.temp.cleanup()

    def _read(self):
        size = bytearray()
        while (ch := self.stream.read(1)) != b":":
            if not ch.isdigit() or len(size) > 9:
                raise ConnectionError("Broken Marionette response")
            size.extend(ch)
        return json.loads(self.stream.read(int(size)))

    def _call(self, name, **params):
        self.seq += 1
        msg = json.dumps([0, self.seq, name, params]).encode()
        self.sock.sendall(str(len(msg)).encode() + b":" + msg)
        kind, seq, error, response = self._read()
        if (kind, seq) != (1, self.seq) or error:
            raise RuntimeError(f"{name} failed: {error}")
        return response

    def resize(self, width, height):
        return self._call("WebDriver:SetWindowRect", width=width, height=height)

    def install(self, path=ROOT / "dist" / "RepoLens-generic.xpi"):
        return self._call("Addon:Install", path=str(Path(path).resolve(strict=True)), temporary=True)

    def open(self, url=URL):
        self._call("WebDriver:Navigate", url=url)

    def js(self, script, *args):
        return self._call("WebDriver:ExecuteScript", script=script, args=args,
                          newSandbox=True, sandbox="default")["value"]

    def wait(self, expression, timeout=15):
        until = time.monotonic() + timeout
        while time.monotonic() < until:
            result = self.js(f"return ({expression})")
            if result:
                return result
            time.sleep(0.15)
        raise TimeoutError(f"{expression} at {self.js('return location.href')}")

    def screenshot(self, path):
        encoded = self._call("WebDriver:TakeScreenshot", full=False)["value"]
        Path(path).write_bytes(base64.b64decode(encoded))


if __name__ == "__main__":
    with Firefox() as ff:
        print("Installed", ff.install())
        ff.open()
        ff.wait("document.getElementById('rl-toolbar') !== null")
        ff.wait("!document.querySelector('.rl-total').textContent.includes('+')")
        assert not ff.js("return document.querySelector('.rl-message').textContent")
        groups = ff.wait("document.querySelectorAll('[data-rl-group]').length")
        ff.wait("document.fonts.status === 'loaded'")
        ff.screenshot(ROOT / "dist" / "preview.png")
        print(f"PASS: toolbar and {groups} groups on {URL}")

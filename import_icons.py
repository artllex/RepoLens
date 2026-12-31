"""Refresh the bundled Lucide geometry. Optional, not called by build.py."""
import base64
import hashlib
import io
import json
from pathlib import Path
import re
import tarfile
from urllib.request import urlopen
import xml.etree.ElementTree as ET

VERSION = "1.97.0"
DIGEST = "7wm+LtQyc8zgtUk8aLjsEizjAj1wEwOjz1wPXkyJulrKFEcWXuvub2DvKUCyAvXqKhMCb/FEA9XST538kpDM7A=="
src = Path(__file__).resolve().parent / "src"
url = f"https://registry.npmjs.org/lucide-static/-/lucide-static-{VERSION}.tgz"
data = urlopen(url, timeout=30).read()
if base64.b64encode(hashlib.sha512(data).digest()).decode() != DIGEST:
    raise ValueError("Unexpected Lucide archive digest")
icons = {}
with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as archive:
    license_text = archive.extractfile("package/LICENSE").read().decode()
    for item in archive:
        match = re.fullmatch(r"package/icons/([a-z0-9-]+)\.svg", item.name)
        if not match or not item.isfile():
            continue
        tree = ET.fromstring(archive.extractfile(item).read())
        shapes = []
        for element in tree:
            tag = element.tag.split("}")[-1]
            if tag not in ("path","line","rect","circle","ellipse","polyline","polygon"):
                raise ValueError((item.name, tag))
            safe = {"d","cx","cy","r","rx","ry","x","y","x1","x2","y1","y2","width","height","points","transform","fill","stroke-width"}
            if not set(element.attrib) <= safe or "url(" in str(element.attrib):
                raise ValueError((item.name, element.attrib))
            shapes.append([tag, element.attrib])
        if shapes:
            icons[match[1]] = shapes
if len(icons) < 1500:
    raise ValueError(len(icons))
payload = json.dumps(icons,sort_keys=True,separators=(",",":"))
(src / "lucide.js").write_text(
    f"// Lucide {VERSION} | Lucide-LICENSE.txt\nglobalThis.repoLensSymbols = () => ({payload});\n", encoding="utf-8")
(src / "Lucide-LICENSE.txt").write_text(license_text, encoding="utf-8")
print(len(icons), "icons")

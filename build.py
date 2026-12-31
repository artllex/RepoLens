"""Build the extension using only the Python standard library."""
import json
import zipfile
from pathlib import Path

root = Path(__file__).resolve().parent
src = root / "src"
dist = root / "dist"
dist.mkdir(exist_ok=True)
output = dist / "RepoLens-generic.xpi"
manifest = json.loads((src / "manifest.json").read_text(encoding="utf-8"))
scripts = manifest["content_scripts"][0]
files = ["manifest.json", *manifest["icons"].values(), "Lucide-LICENSE.txt", *scripts["js"], *scripts["css"]]
data = {name: (src / name).read_bytes() for name in files}
with zipfile.ZipFile(output, "w", compression=zipfile.ZIP_DEFLATED) as archive:
    for name, content in data.items():
        archive.writestr(name, content)
with zipfile.ZipFile(output) as archive:
    assert archive.testzip() is None and set(archive.namelist()) == set(files)
print(output)

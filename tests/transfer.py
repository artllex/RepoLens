"""Export, import, reset and the invalid file path in an isolated Firefox."""
import json
import time
from pathlib import Path
from firefox import Firefox, FULL_PROFILE, ROOT, URL


with Firefox() as ff:
    ff.install(ROOT / "dist/RepoLens-generic.xpi")
    ff.open()
    js, wait = ff.js, ff.wait
    def click(selector):
        js("document.querySelector(arguments[0]).click()",selector)
    def send(data):
        path = Path(ff.temp.name)/"test.json"
        path.write_text(json.dumps(data),encoding="utf-8")
        item = ff._call("WebDriver:FindElement",using="css selector",value=".rl-transfer input[type=file]")
        element = item.get("value",item)
        ff._call("WebDriver:ElementSendKeys",id=next(iter(element.values())),text=str(path))
    source = "document.querySelector('#rl-root')?.dataset.rlSource"
    ready = FULL_PROFILE
    wait(ready)
    expected = js("return Array.from(document.querySelectorAll('.rl-name'), el=>el.textContent)")
    click("#rl-settings")
    ff.screenshot(ROOT/"dist/settings.png")
    click('[aria-label="Export public groups"]')
    target = Path(ff.temp.name)/"artllex.repolens.json"
    for _ in range(50):
        if target.exists() and target.stat().st_size>0: break
        time.sleep(.1)
    assert target.exists(), js("return document.querySelector('.rl-transfer').innerText")
    doc = json.loads(target.read_text(encoding="utf-8"))
    actual = [name for group in doc['groups'].values() for name in group['repositories']]
    assert sorted(expected)==sorted(actual) and doc['owner']=='artllex', (len(actual),set(expected)^set(actual))
    print("PASS: public-only download and complete assignment list")
    send({"groups":{"Bad":{"repositories":["MoneyLens"],"color":"unknown"}}})
    wait("document.querySelector('.rl-transfer [role=status]').innerText.includes('Unknown group color')")
    assert js("return " + source) == 'public'
    send({"version":1,"groups":{"My artwork":{"repositories":["MoneyLens"],"icon":"palette","color":"pink"}}})
    wait("!document.querySelector('[aria-label=\"Apply import\"]').hidden")
    click('[aria-label="Apply import"]')
    wait(source+"==='imported'")
    ff.open(URL)
    wait(ready)
    wait(source+"==='imported'")
    assert js("""return !!document.querySelector('[data-rl-group="My artwork"][data-rl-color=pink] [data-symbol=palette]')""")
    click("#rl-settings")
    click('[aria-label="Remove imported file"]')
    click('[aria-label="Apply import"]')
    wait(source+"==='public'")
    assert js("return document.querySelector('[data-rl-repo=moneylens]').closest('details').dataset.rlGroup")=="Extensions/Firefox/Lens"
    print("PASS: reject invalid file, confirm import, custom style, reload and reset")
    ff.open(URL+"&q=lens")
    wait("document.querySelector('[data-rl-repo=moneylens]') && document.querySelector('[data-rl-repo=repolens]')")
    click("#rl-settings")
    click('[aria-label="Export public groups"]')
    wait("document.querySelector('.rl-transfer').innerText.includes('Clear the GitHub filters')")
    print("PASS: filtered view cannot be exported as a full profile")

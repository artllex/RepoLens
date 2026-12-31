"""Verify the generic XPI against two public GitHub profiles, signed out."""
import json
from functools import cache
from urllib.request import Request, urlopen
from firefox import Firefox, FULL_PROFILE, ROOT, URL


OTHER_URL = "https://github.com/octocat?tab=repositories"
LENS = "Extensions/Firefox/Lens"
MOVE = "[data-rl-repo=moneylens] .rl-move"
GROUPS = "#rl-toolbar .rl-tabs button:first-child"
LIST = "#rl-toolbar .rl-tabs button:last-child"


@cache
def public_repos():
    """Compare the UI with GitHub's signed-out list, independently of RepoLens."""
    names = set()
    url = "https://api.github.com/users/artllex/repos?per_page=100&type=owner"
    page = 1
    while True:
        with urlopen(f"{url}&page={page}", timeout=15) as response:
            repos = json.load(response)
        assert all(r["visibility"] == "public" and r["owner"]["login"].lower() == "artllex" for r in repos)
        names.update(r["name"].lower() for r in repos)
        if len(repos) < 100:
            return names
        page += 1


@cache
def published_assignments():
    request = Request("https://api.github.com/repos/artllex/artllex/contents/.repolens.json",
                      headers={"Accept": "application/vnd.github.raw+json"})
    with urlopen(request, timeout=15) as response:
        profile = json.load(response)
    assert profile["owner"] == "artllex"
    assignments = {}
    for path, group in profile["groups"].items():
        for name in group["repositories"]:
            key = name.lower()
            assert key not in assignments, f"Duplicate entry in the published file: {name}"
            assignments[key] = path
    assert assignments.keys() == public_repos(), "Public repository list and profile file differ"
    return assignments


def click(ff, selector):
    ff.js("document.querySelector(arguments[0]).click()", selector)


def check_view(ff, grouped):
    ff.wait("document.querySelector('#rl-toolbar .rl-tabs button')")
    state = ff.js("""
        const pressed = [...document.querySelectorAll('#rl-toolbar .rl-tabs button')]
            .map(b => b.getAttribute('aria-pressed') === 'true');
        return [pressed, document.querySelector('.rl-tree').offsetHeight > 0,
                document.querySelector('#user-repositories-list ul').offsetHeight > 0];
    """)
    assert state == [[grouped, not grouped], grouped, not grouped], state


def check_public(ff, moved=False):
    ff.wait("document.querySelector('#rl-root')?.dataset.rlSource === 'public'", timeout=45)
    ff.wait(FULL_PROFILE, timeout=45)
    check_view(ff, True)
    assert not ff.js("return document.querySelector('.rl-message').textContent")
    rows = ff.js("""return [...document.querySelectorAll('[data-rl-repo]')].map(row => row.dataset.rlRepo)""")
    assert len(set(rows)) == len(rows)
    assert set(rows) == public_repos(), set(rows) ^ public_repos()
    counts = ff.js("""
        return Object.fromEntries([...document.querySelectorAll('[data-rl-group]')].map(group => {
            const summary = group.querySelector('summary');
            return [group.dataset.rlGroup, [
                group.querySelectorAll('[data-rl-repo]').length,
                Number(summary.querySelector('.rl-count').textContent),
                !!summary.querySelector('.rl-symbol [data-symbol]')?.dataset.symbol
            ]];
        }));
    """)
    assert all(icon and rows == label for rows, label, icon in counts.values()), counts
    expected = published_assignments().copy()
    assert expected["moneylens"] == LENS
    if moved:
        expected["moneylens"] = "Personal/Favourites"
    actual = ff.js("""return Object.fromEntries([...document.querySelectorAll('[data-rl-repo]')]
                   .map(row => [row.dataset.rlRepo, row.closest('details').dataset.rlGroup]))""")
    assert expected == actual, [(key, path, actual.get(key)) for key, path in expected.items()
                                if actual.get(key) != path]


if __name__ == "__main__":
    with Firefox() as ff:
        ff.install(ROOT / "dist" / "RepoLens-generic.xpi")
        ff.open(URL)
        check_public(ff)
        print(f"PASS: public source, automatic Groups, {len(public_repos())} distinct public repositories, counts and icons")
        ff.screenshot(ROOT / "dist/profile.png")

        click(ff, MOVE)
        ff.js("document.querySelector('.rl-edit input').value = 'Personal / Favourites'")
        click(ff, "dialog[open] .rl-primary")
        check_public(ff, moved=True)
        ff.open(URL)
        check_public(ff, moved=True)
        click(ff, MOVE)
        click(ff, 'dialog[open] [aria-label="Restore automatic group"]')
        check_public(ff)
        print("PASS: local move takes precedence after reload, reset restores the public group")

        click(ff, LIST)
        check_view(ff, False)
        ff.open(OTHER_URL)
        check_view(ff, False)
        click(ff, GROUPS)
        check_view(ff, True)
        assert ff.js("return document.querySelector('#rl-root').dataset.rlSource !== 'public'")
        ff.open(URL)
        ff.wait("document.querySelector('#rl-root')?.dataset.rlSource === 'public'", timeout=45)
        check_view(ff, False)
        click(ff, GROUPS)
        check_public(ff)
        print("PASS: List is remembered per owner and the reset survives navigation")

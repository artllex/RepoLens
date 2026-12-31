"""Exercise incremental grouping in Firefox on about:blank, without GitHub."""
from firefox import Firefox, ROOT


CHECK = """
const {buildTree, rulesFor} = globalThis.repoLensRules;
const {append} = globalThis.repoLensTree;
const profile = rulesFor("demo", {demo: {
  "Extensions/Firefox": ["firefox"],
  "Extensions/VS Code": ["code"],
  "Extensions": ["one", "two"],
  "Data Science": ["data"]
}});
const assignments = new Map([["manual", "Extensions/VS Code/Tools"]]);
const repos = (...keys) => keys.map(key => ({key, topics: []}));
const first = repos("code", "unknown");
const second = first.concat(repos("one", "two", "data", "firefox", "manual"));
const tree = document.createElement("section");
document.body.append(tree);
const created = [];
function row(repo) {
  created.push(repo.key);
  const button = document.createElement("button");
  button.dataset.rlRepo = repo.key;
  button.setAttribute("aria-label", repo.key);
  return button;
}
function branch(group, open) {
  const el = document.createElement("details");
  el.dataset.rlGroup = group.id;
  el.innerHTML = '<summary><span class="rl-count"></span></summary><div class="rl-children"></div>';
  el.querySelector(".rl-count").textContent = group.size;
  const body = el.lastElementChild;
  for (const repo of group.rows) body.append(row(repo));
  for (const child of group.children) body.append(branch(child, true));
  el.open = open;
  return el;
}
function check(ok, message) {
  if (!ok) throw new Error(message);
}
function update(before, after) {
  return append(tree, before, after, profile, assignments, row, branch);
}
function full(repos) {
  return buildTree(repos, profile, assignments).children.map(g => branch(g, g.id === "Extensions"));
}
tree.append(...full(first));
const old = tree.querySelector("button");
const group = old.closest("details");
const other = tree.lastElementChild;
other.open = true;
group.open = false;
const focus = other.querySelector("button");
focus.focus();
created.length = 0;
check(update(first, second), "page rejected");
check(created.length === 5 && !created.includes("code") && !created.includes("unknown"), "rebuilt rows");
check(document.activeElement === focus && old.isConnected && !group.open && other.open, "lost focus or folds");
check(!tree.firstElementChild.open && tree.querySelector('[data-rl-group="Extensions/Firefox"]').open,
      "wrong defaults for newly inserted groups");
group.open = true;
other.open = false;
check(tree.innerHTML === full(second).map(el => el.outerHTML).join(""), "order, counts or markup differ");

const third = second.concat(repos("more"));
check(update(second, third), "second append rejected");
check(tree.innerHTML === full(third).map(el => el.outerHTML).join(""), "subsequent append differs");
const before = tree.innerHTML;
for (const invalid of [third, second, [...repos("early"), ...third], [...third, third[0]],
                       [{...third[0]}, ...third.slice(1), ...repos("later")]]) {
  check(!update(third, invalid) && tree.innerHTML === before, "invalid prefix accepted or changed DOM");
}
other.remove();
const stale = tree.innerHTML;
check(!update(third, third.concat(repos("new"))) && tree.innerHTML === stale, "stale DOM partly changed");
return true;
"""

if __name__ == "__main__":
    source = "\n".join((ROOT / "src" / name).read_text(encoding="utf-8")
                       for name in ("domains.js", "rules.js", "tree.js"))
    with Firefox() as ff:
        assert ff.js(source + "\n" + CHECK)
    print("PASS: incremental order, counts, focus, folds and safe fallback")

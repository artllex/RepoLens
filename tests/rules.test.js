const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
require("../src/profile.js");
require("../src/domains.js");
require("../src/rules.js");
require("../src/lucide.js");
const {rulesFor, buildTree, topicColor} = globalThis.repoLensRules;
const profile = { alex: {
  "Extensions/Firefox/Lens": ["SampleLens"],
  "Extensions/AutoHotkey": ["Script"],
  "Data Science/Models": ["Model"]
}};
const rules = rulesFor("alex", profile);
const repo = (key, ...topics) => ({key, topics});
test("catalog paths, topics and graphics are unambiguous and usable", () => {
  const {catalog,style} = repoLensRules;
  const icons = repoLensSymbols();
  const paths = new Set(catalog.map(([path])=>path.toLowerCase()));
  const tags = new Set();
  assert.equal(paths.size,catalog.length);
  assert.ok(paths.size >= 236);
  for (const [path,icon,color,topics] of catalog) {
    assert.ok(icons[icon]?.length,path);
    assert.deepEqual(style(path),{icon,color});
    assert.ok(paths.has(path.split("/")[0].toLowerCase()));
    assert.ok(path.length<=100 && path.split("/").length<=4);
    for(const tag of topics.split(" ").filter(Boolean)){
      assert.ok(!tags.has(tag),tag);
      tags.add(tag);
    }
  }
  assert.equal(rules.classify(repo("sample","graphics")), "Graphics");
  assert.equal(rules.classify(repo("sample","illustration")), "Graphics/Illustration");
  assert.equal(rules.classify(repo("sample","music")), "Music");
  assert.equal(style("Mine/Graphics").icon,"palette");
});
test("personal rules are case insensitive, scoped and override conflicting topics", () => {
  assert.equal(rules.classify(repo("script", "utilities")), "Extensions/AutoHotkey");
  assert.equal(rulesFor("sam", profile).classify(repo("script", "utilities")), "Applications/Utilities");
  assert.equal(rules.classify(repo("model")), "Data Science/Models");
  assert.equal(rules.classify(repo("other")), "Other");
});
test("specific topics win, including fixes for other extensions", () => {
  assert.equal(rules.classify(repo("a", "applications", "utilities")), "Applications/Utilities");
  assert.equal(rules.classify(repo("b", "windhawk", "bug-fixes")), "Fixes & Contributions/Bug fixes");
  assert.equal(rules.classify(repo("c", "extensions", "firefox-extension", "lens")), "Extensions/Firefox/Lens");
  assert.equal(rules.classify({...repo("x", "lens"), archived:true}), "Archive");
  assert.equal(topicColor("extensions"), "green");
  assert.equal(topicColor("lens"), "cyan");
});
test("hierarchy preserves order and every repo appears once with correct local overrides", () => {
  const tree = buildTree([repo("script"),repo("samplelens"),repo("model"),repo("z")],rules,new Map([["z","Custom/Utilities"]]));
  assert.deepEqual(tree.children.map(g=>g.name), ["Data Science","Extensions","Custom"]);
  assert.deepEqual(tree.children[1].children.map(g=>g.name), ["Firefox","AutoHotkey"]);
  assert.equal(tree.size,4);
  assert.equal(tree.children[1].size,2);
  assert.equal(tree.children[2].children[0].rows[0].key,"z");
});
const file = __dirname + "/../.local/profile.json";
test("no collisions or case mismatches in local profile", {skip:!fs.existsSync(file)}, () => {
  const local = JSON.parse(fs.readFileSync(file, "utf8"));
  for (const [owner, groups] of Object.entries(local)) {
    const lookup = rulesFor(owner,local);
    for(const [path,names] of Object.entries(groups)) {
      for(const name of names) assert.equal(lookup.classify(repo(name.toLowerCase())),path);
    }
  }
});

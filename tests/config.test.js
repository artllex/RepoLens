const test = require("node:test");
const assert = require("node:assert/strict");
for (const part of ["profile","domains","rules","lucide","library","config"]) require("../src/"+part+".js");
const {decode,isPublic,snapshot,remote} = repoLensConfig;
const {rulesFor,buildTree} = repoLensRules;
const repo = (name,label="Public") => ({name,key:name.toLowerCase(),topics:["music"],labels:[label]});
const file = groups => JSON.stringify({version:1,owner:"sample",groups});
const list = (...repositories) => ({repositories});
const owner = decode(file({"Work/Code":{icon:"cpu",color:"blue",...list("Tool","Hidden")}}),"sample");
const profile = rulesFor("sample",{},owner);
test("author config matches only public repositories and never creates missing rows",()=>{
  assert.equal(profile.classify(repo("TOOL")),"Work/Code");
  assert.deepEqual(profile.style("Work/Code"),{icon:"cpu",color:"blue"});
  assert.equal(profile.classify(repo("Hidden","Private")),"Music");
  assert.equal(profile.classify(repo("Unmatched")),"Music");
  const tree = buildTree([repo("Tool")],profile,new Map([["tool","Custom"]]));
  assert.equal(tree.size,1);
  assert.equal(tree.children[0].name,"Custom");
  assert.equal(rulesFor("elsewhere",{},owner).classify(repo("Tool")),"Music");
});
test("local import overrides published assignments, explicit local moves win",()=>{
  const local = decode(file({Cinema:list("Tool")}),"sample");
  const rules = rulesFor("sample",{},owner,local);
  assert.equal(rules.classify(repo("tool")),"Cinema");
  assert.equal(buildTree([repo("tool")],rules,new Map([["tool","Mine"]])).children[0].name,"Mine");
});
test("export omits non-public, ambiguous, invisible and orphan entries",()=>{
  const rows = [repo("Tool"),repo("Backup","Public archive"),repo("Hidden","Private"),
    repo("InternalName","Internal"),{...repo("Ambiguous"),labels:["Public","Private"]},
    {...repo("Invisible"),labels:[]},{name:"NoLabel"}];
  assert.deepEqual(rows.filter(isPublic).map(r=>r.name),["Tool","Backup"]);
  const text = snapshot("sample",rows,profile,new Map([["hidden","OnlyPrivate"]]),new Map([["OnlyPrivate","box"]]));
  const cfg = decode(text,"sample");
  assert.deepEqual(Object.values(cfg.groups).flatMap(g=>g.repositories).sort(),["Backup","Tool"]);
  assert.doesNotMatch(text,/Hidden|InternalName|Ambiguous|Invisible|NoLabel|OnlyPrivate/);
  assert.throws(()=>snapshot("sample",rows.slice(2),profile,new Map(),new Map()));
});
test("untrusted JSON is bounded and validated before replacing any local data",()=>{
  for (const data of ["{", "x".repeat(524289), '{"groups":{"__proto__":{"repositories":["test"]}}}',
      '{"owner":"different","groups":{}}', '{"version":2,"groups":{}}',file({A:list("Tool"),B:list("tool")}),
      file({"A//B":list("a")}),file({"A/B/C/D/E":list("a")}),file({A:list("../secret")}),
      file({A:{...list("a"),icon:"https://invalid.invalid"}}),file({A:{...list("a"),color:"red;"}})]) {
    assert.throws(()=>decode(data,"sample"));
  }
});
test("anonymous default-branch fetch, cache, failure and size limit",async t=>{
  const calls=[];
  t.mock.method(globalThis,"fetch",async (url, opts)=>{
    calls.push(url);
    assert.equal(opts.credentials,"omit");
    assert.equal(opts.redirect,"error");
    assert.equal(opts.referrerPolicy,"no-referrer");
    if (url.includes("/missing/")) return new Response("",{status:404});
    if (url.includes("/invalid/")) return new Response("{");
    if (url.includes("/large/")) return new Response(" ".repeat(600000));
    if (url.includes("/offline/")) throw new Error();
    return new Response(file({Code:list("Tool")}));
  });
  assert.equal((await remote("../invalid")).state,"unavailable");
  assert.equal((await remote("sample")).state,"public");
  assert.equal((await remote("sample")).state,"public");
  assert.deepEqual(calls,["https://raw.githubusercontent.com/sample/sample/HEAD/.repolens.json"]);
  for (const [user,state] of Object.entries({missing:"missing",invalid:"invalid",large:"invalid",offline:"unavailable"}))
    assert.equal((await remote(user)).state,state);
});

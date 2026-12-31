(() => {
  "use strict";
  const maxBytes = 512 * 1024;
  const colors = new Set(["violet","blue","green","orange","pink","yellow","cyan","gray"]);
  const ownerPattern = /^[a-z0-9][a-z0-9-]{0,38}$/i;
  const plain = value => value !== null && typeof value === "object" && !Array.isArray(value);
  const bytes = text => new TextEncoder().encode(text).length;
  function check(ok, message) {
    if (!ok) throw new Error(message);
  }
  function validPath(path) {
    const parts = path.split("/");
    return path.length <= 100 && parts.length <= 4 &&
      parts.every(p => p && p === p.trim() && !["__proto__","prototype","constructor"].includes(p)) &&
      !/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(path);
  }
  function isPublic(repo) {
    return repo.labels?.length > 0 && repo.labels.every(label => /^public(?: archive[d]?)?$/i.test(label));
  }

  // JSON is always data. Only defined fields, bundled icon names and palette
  // entries can reach the renderer. Owner files never introduce new rows.
  function decode(text,owner) {
    check(typeof text === "string" && bytes(text) <= maxBytes,"The file exceeds 512 KiB.");
    let input;
    try { input = JSON.parse(text.replace(/^\uFEFF/,"")); }
    catch { throw new Error("Invalid JSON."); }
    check(plain(input) && plain(input.groups),"Missing groups object.");
    check(input.version === undefined || input.version === 1,"Unsupported profile version.");
    check(ownerPattern.test(owner) && (input.owner === undefined ||
      (typeof input.owner === "string" && input.owner.toLowerCase() === owner)), "This profile belongs to another account.");
    const entries = Object.entries(input.groups);
    check(entries.length > 0 && entries.length <= 1000,"Expected 1–1,000 groups.");
    const groups = Object.create(null);
    const names = new Set();
    for (const [path,group] of entries) {
      check(validPath(path) && plain(group) && Array.isArray(group.repositories),"Invalid group path or repository list.");
      const {icon,color,repositories} = group;
      check(icon === undefined || (typeof icon === "string" && globalThis.repoLensLibrary.hasIcon(icon)), "Unknown group icon.");
      check(color === undefined || colors.has(color),"Unknown group color.");
      for (const name of repositories) {
        check(typeof name === "string" && /^[a-zA-Z0-9_.-]{1,100}$/.test(name) && name !== "." && name !== "..", "Invalid repository name.");
        const id = name.toLowerCase();
        check(!names.has(id),"A repository is listed more than once.");
        names.add(id);
      }
      groups[path] = {repositories, ...(icon && {icon}), ...(color && {color})};
    }
    check(names.size > 0, "The file has no repository assignments.");
    return {version:1,owner,groups};
  }

  // Build from positively identified public rows, never by redacting a private
  // source file. Do not retain orphaned names, groups or style overrides.
  function snapshot(owner, repos, profile, assignments, overrides) {
    const publicRows = repos.filter(isPublic);
    const tree = globalThis.repoLensRules.buildTree(publicRows,profile,assignments);
    const groups = Object.create(null);
    function include(group) {
      const {icon,color} = profile.style(group.id);
      groups[group.id] = {
        icon: overrides.get(group.id) || icon, color,
        repositories: group.rows.map(r => r.name)
      };
      group.children.forEach(include);
    }
    tree.children.forEach(include);
    const text = JSON.stringify({version:1,owner,groups}, null, 2) + "\n";
    decode(text,owner);
    return text;
  }

  const cache = new Map();
  async function remote(owner) {
    if (!ownerPattern.test(owner)) return {state:"unavailable"};
    const existing = cache.get(owner);
    if (existing && existing.until > Date.now()) return existing.value;
    const value = request(owner);
    cache.set(owner,{value,until:Date.now()+120000});
    const result = await value;
    if (result.state === "unavailable") cache.delete(owner);
    return result;
  }
  async function request(owner) {
    try {
      const url = "https://raw.githubusercontent.com/" + owner + "/" + owner + "/HEAD/.repolens.json";
      const response = await fetch(url, {credentials:"omit",referrerPolicy:"no-referrer",
        redirect:"error",signal:AbortSignal.timeout(5000)});
      if (response.status === 404) return {state:"missing"};
      if (!response.ok) return {state:"unavailable"};
      const reader = response.body.getReader();
      const decoder = new TextDecoder("utf-8",{fatal:true});
      let size = 0, text = "";
      while (true) {
        const {value,done} = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > maxBytes) {
          await reader.cancel();
          return {state:"invalid"};
        }
        text += decoder.decode(value,{stream:true});
      }
      try { return {state:"public",config:decode(text + decoder.decode(),owner)}; }
      catch { return {state:"invalid"}; }
    } catch { return {state:"unavailable"}; }
  }
  globalThis.repoLensConfig = {maxBytes,validPath,isPublic,decode,snapshot,remote};
})();

(() => {
  const { catalog, style } = globalThis.repoLensRules;
  const normalize = s => s.toLowerCase().replaceAll("ł","l").normalize("NFD")
    .replace(/\p{M}/gu,"").replace(/[-/]/g," ");
  const compare = (a,b) => a.localeCompare(b,"en");
  const matches = (text, query) => query.split(/\s+/).every(word => text.includes(word));
  const labels = new Map(catalog.map(([path,icon,,tags,words]) =>
    [path, normalize([path,icon,tags,words].join(" "))]));
  for (const [path,text] of labels) {
    if (path.includes("/")) labels.set(path,text + " " + labels.get(path.split("/")[0]));
  }
  let geometry, iconIndex;
  function hasIcon(name) {
    geometry ??= globalThis.repoLensSymbols();
    return Object.hasOwn(geometry,name);
  }
  function draw(name) {
    if (!hasIcon(name)) return null;
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns,"svg");
    svg.setAttribute("viewBox","0 0 24 24");
    svg.setAttribute("aria-hidden","true");
    svg.dataset.symbol = name;
    for (const [type,attrs] of geometry[name]) {
      const shape = document.createElementNS(ns,type);
      for (const [key,value] of Object.entries(attrs)) shape.setAttribute(key,value);
      svg.append(shape);
    }
    return svg;
  }
  function indexIcons() {
    // Lucide aliases are searchable, but each drawing is shown only once.
    const byShape = new Map();
    const keywords = new Map();
    for (const [path,icon] of catalog) {
      keywords.set(icon, (keywords.get(icon) || "") + " " + labels.get(path));
    }
    for (const [name,nodes] of Object.entries(geometry)) {
      const key = JSON.stringify(nodes);
      if (!byShape.has(key)) byShape.set(key, { name, text:"", aliases:[] });
      const entry = byShape.get(key);
      entry.aliases.push(name);
      entry.text += " " + normalize(name) + " " + (keywords.get(name) || "");
    }
    const priority = [...new Set(catalog.map(row => row[1]))];
    for (const entry of byShape.values()) {
      const position = priority.findIndex(name => entry.aliases.includes(name));
      entry.rank = position < 0 ? Infinity : position;
      if (position >= 0) entry.name = priority[position];
    }
    return [...byShape.values()].sort((a,b) => a.rank-b.rank);
  }

  function widgets({el, button, root, overrides, style = globalThis.repoLensRules.style}) {
    function search(placeholder, onChange) {
      const input = el("input", "rl-query");
      input.type = "search";
      input.placeholder = placeholder;
      input.setAttribute("aria-label",placeholder);
      input.maxLength = 100;
      input.autocomplete = "off";
      input.addEventListener("input", onChange);
      return input;
    }

    function groupBrowser(paths, input) {
      const panel = el("div", "rl-library");
      const heading = el("div","rl-library-heading");
      const count = el("span","rl-library-count");
      const filter = search("Search groups · e.g. graphics, electronics", refresh);
      const grid = el("div","rl-choices");
      const all = [...new Set([...paths,...labels.keys()])].sort(compare);
      const roots = all.filter(path => !path.includes("/"));
      const active = button(null, "Show current groups", () => select("current"), "In use");
      const browse = button(null, "Browse the group catalog", () => select("catalog"), "Catalog");
      const tabs = el("div","rl-tabs");
      tabs.append(browse,active);
      heading.append(tabs,count);
      panel.append(heading,filter,grid);
      let mode;
      function select(next) {
        mode = next;
        active.setAttribute("aria-pressed", String(mode === "current"));
        browse.setAttribute("aria-pressed", String(mode === "catalog"));
        refresh();
      }
      function refresh() {
        const query = normalize(filter.value.trim());
        const from = mode === "current" ? [...paths] : all;
        const results = from.filter(path => matches(labels.get(path) || normalize(path),query));
        if (query) {
          const rank = path => {
            const text = normalize(path);
            if (text === query || normalize(path.split("/").at(-1)) === query) return 0;
            if (text.startsWith(query)) return 1;
            if (roots.includes(path) && labels.get(path)?.includes(" " + query)) return 2;
            return 3;
          };
          results.sort((a,b) => rank(a) - rank(b));
        } else if (mode === "catalog") {
          results.sort((a,b) => Number(!roots.includes(a)) - Number(!roots.includes(b)));
        }
        count.textContent = results.length + (results.length === 1 ? " group" : " groups");
        grid.replaceChildren();
        for (const path of results) {
          const info = style(path);
          const parts = path.split("/");
          const title = parts.pop();
          const item = button(null,path,() => {
            input.value = path;
            input.setCustomValidity("");
            highlight();
            input.focus();
          });
          item.dataset.path = path;
          item.dataset.rlColor = info.color;
          const name = el("span","rl-choice-text");
          name.append(el("span","",title));
          if (parts.length) name.append(el("small","",parts.join(" / ")));
          const mark = draw(overrides.get(path) || info.icon);
          if (mark) item.append(mark);
          item.append(name);
          grid.append(item);
        }
        if (!results.length) grid.append(el("p","rl-empty","No matches. Type a new group or path above to create it."));
        highlight();
        grid.scrollTop = 0;
      }
      function highlight() {
        for (const item of grid.children) {
          if (item.dataset.path) item.setAttribute("aria-pressed", String(item.dataset.path === input.value.trim()));
        }
      }
      input.addEventListener("input", highlight);
      filter.addEventListener("keydown", e => {
        if (e.key === "Enter") {
          e.preventDefault();
          grid.querySelector("button")?.click();
        }
      });
      select("catalog");
      return panel;
    }

    function chooseIcon(path, trigger, apply) {
      if (!geometry) return;
      iconIndex ??= indexIcons();
      const dlg = el("dialog","rl-edit rl-icon-dialog");
      dlg.setAttribute("aria-label","Group icon for " + path);
      const heading = el("strong","","Group icon");
      const context = el("p","",path);
      const filter = search("Search icons · e.g. cpu, database", () => { page = 0; refresh(); });
      const grid = el("div","rl-icon-grid");
      const footer = el("div","rl-footer");
      const pager = el("div","rl-pager");
      const range = el("span","rl-library-count");
      range.setAttribute("aria-live","polite");
      const prev = button(null,"Previous icons",() => { page--; refresh(); },"←");
      const next = button(null,"Next icons",() => { page++; refresh(); },"→");
      const preview = el("div","rl-chosen");
      const original = style(path);
      dlg.dataset.rlColor = original.color;
      const initial = overrides.get(path) || original.icon;
      let chosen = initial;
      let page = 0;
      const limit = 48;
      const reset = button(null,"Restore default icon",() => choose(original.icon),"Use default");
      const cancel = button(null,"Cancel",() => dlg.close(),"Cancel");
      const save = button(null,"Save group icon",() => {
        dlg.close();
        apply(chosen === original.icon ? null : chosen);
      },"Save");
      save.classList.add("rl-primary");
      footer.append(reset,cancel,save);
      pager.append(preview,prev,range,next);
      dlg.append(heading,context,filter,grid,pager,footer);
      root.append(dlg);
      dlg.addEventListener("close",() => {
        dlg.remove();
        if (trigger.isConnected) trigger.focus();
      });
      function choose(id) {
        chosen = id;
        preview.replaceChildren(draw(id),el("span","",id));
        reset.disabled = id === original.icon;
        for (const item of grid.querySelectorAll("button")) {
          item.setAttribute("aria-pressed",String(item.dataset.icon === chosen));
        }
      }
      function refresh() {
        const query = normalize(filter.value.trim());
        const result = iconIndex.filter(entry => matches(entry.text,query));
        const preferred = entry => query ? normalize(entry.name) === query : entry.aliases.includes(initial);
        result.sort((a,b) => Number(preferred(b)) - Number(preferred(a)));
        const start = page * limit;
        prev.disabled = page === 0;
        next.disabled = start + limit >= result.length;
        range.textContent = result.length ? (start+1)+"–"+Math.min(start+limit,result.length)+" / "+result.length : "0";
        grid.replaceChildren();
        for (const entry of result.slice(start,start+limit)) {
          const id = entry.aliases.includes(chosen) ? chosen : entry.name;
          const item = button(null,id,() => choose(id));
          item.dataset.icon = id;
          item.append(draw(id));
          grid.append(item);
        }
        if (!result.length) grid.append(el("p","rl-empty","No matching icons."));
        choose(chosen);
        grid.scrollTop = 0;
      }
      refresh();
      dlg.showModal();
      filter.focus();
    }
    return {groupBrowser, chooseIcon};
  }
  globalThis.repoLensLibrary = { draw, widgets, hasIcon };
})();

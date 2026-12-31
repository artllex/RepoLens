(() => {
  const groups = [
    ["Data Science", "violet", "data-science machine-learning ml statistics data-analysis ai"],
    ["Applications", "blue", "applications application desktop-app utilities"],
    ["Extensions", "green", "extensions browser-extension firefox-extension lens windhawk windows-explorer vscode-extension"],
    ["VST Workstation", "orange", "vst-workstation midi vst audio-plugin"],
    ["Fixes & Contributions", "pink", "fixes-and-contributions bug-fixes bugfix open-source-contributions"],
    ["Research", "yellow", "research experiments"],
    ["Resources", "cyan", "resources assets templates"],
    ["Archive", "gray", "archive archived"],
    ["Other", "gray", ""]
  ];
  const priority = [
    ["Archive", "archive archived"],
    ["Fixes & Contributions/Bug fixes", "bug-fixes bugfix"],
    ["Fixes & Contributions/Open source contributions", "open-source-contributions"],
    ["Fixes & Contributions", "fixes-and-contributions"],
    ["Extensions/Firefox/Lens", "lens"],
    ["Extensions/Firefox", "firefox-extension"],
    ["Extensions/VS Code", "vscode-extension"],
    ["Extensions/Windows Explorer", "windows-explorer"],
    ["Extensions/Windhawk", "windhawk"],
    ["Applications/Utilities", "utilities"]
  ];
  // Keep the original grouping rules and personal profile order independent
  // of the size and ordering of the browsable catalog.
  const coreIcons = ["chart-column", "layout-grid", "puzzle", "music", "wrench",
    "flask-conical", "library", "archive", "folder"];
  const coreKeywords = ["analiza danych statystyka", "aplikacje programy", "rozszerzenia dodatki",
    "muzyka wtyczki syntezatory", "poprawki błędy", "badania naukowe", "zasoby", "archiwum", "inne"];
  const subgroups = [
    ["Data Science/Business Models", "chart-pie", "modele biznesowe"],
    ["Data Science/Entity Resolution", "network", "identyfikacja"],
    ["Data Science/Segmentation & Model Monitoring", "chart-column", "segmentacja"],
    ["Data Science/Custom Transformers", "workflow", "przetwarzanie danych"],
    ["Applications/Utilities", "wrench", "narzędzia"],
    ["Extensions/Firefox", "globe", "przeglądarka"],
    ["Extensions/Firefox/Lens", "scan-eye", "soczewka"],
    ["Extensions/Firefox/More Firefox extensions", "puzzle", "dodatki"],
    ["Extensions/Firefox/Customizations", "swatch-book", "personalizacja"],
    ["Extensions/VS Code", "code-xml", "edytor"],
    ["Extensions/Codex", "bot", "agent"],
    ["Extensions/Terminal", "square-terminal", "konsola"],
    ["Extensions/Windhawk", "wind", "windows"],
    ["Extensions/Windows Explorer", "folder-open", "eksplorator"],
    ["Extensions/AutoHotkey", "keyboard", "skróty klawiszowe"],
    ["Fixes & Contributions/Bug fixes", "bug", "błędy"],
    ["Fixes & Contributions/Modified applications", "folder-code", "modyfikacje"],
    ["Fixes & Contributions/Open source contributions", "git-pull-request", "otwarte oprogramowanie"],
    ["Research/AR Projects", "boxes", "rzeczywistość rozszerzona"],
    ["Research/Human–Agent Collaboration", "users", "współpraca"]
  ];
  const catalog = [
    ...groups.map(([path,color,tags],i) => [path, coreIcons[i], color, tags, coreKeywords[i]]),
    ...subgroups.map(([path,icon,words]) => [path,icon,groups.find(g => g[0] === path.split("/")[0])[1],"",words]),
    ...globalThis.repoLensDomains
  ];
  const lookup = new Map(catalog.map(([path,icon,color]) => [path.toLowerCase(),{icon,color}]));
  function style(path) {
    const parts = path.toLowerCase().split("/");
    const exact = lookup.get(parts.join("/")) || lookup.get(parts.at(-1));
    return {icon:exact?.icon || "folder", color:exact?.color || lookup.get(parts[0])?.color || "cyan"};
  }
  const topics = new Map();
  for (const [name, , color, tags] of catalog) {
    for (const tag of tags.split(" ").filter(Boolean)) topics.set(tag, { name, color });
  }
  function rulesFor(owner, profile = globalThis.repoLensProfile, published, imported) {
    const map = new Map();
    const paths = Object.keys(Object.hasOwn(profile, owner) ? profile[owner] : {});
    for (const path of paths) {
      for (const name of profile[owner][path]) map.set(name.toLowerCase(), path);
    }
    const shared = new Map(), local = new Map(), styles = new Map();
    for (const [config,target] of [[published,shared],[imported,local]]) {
      if (!config || config.owner !== owner) continue;
      for (const [path,group] of Object.entries(config.groups)) {
        paths.push(path);
        for (const name of group.repositories) target.set(name.toLowerCase(),path);
        const defaults = styles.get(path) || style(path);
        styles.set(path,{icon:group.icon || defaults.icon,color:group.color || defaults.color});
      }
    }
    function classify(repo) {
      const visible = globalThis.repoLensConfig?.isPublic(repo);
      if (visible && local.has(repo.key)) return local.get(repo.key);
      if (map.has(repo.key)) return map.get(repo.key);
      if (visible && shared.has(repo.key)) return shared.get(repo.key);
      if (repo.archived) return "Archive";
      for (const [path, tags] of priority) {
        if (tags.split(" ").some(t => repo.topics.includes(t))) return path;
      }
      return repo.topics.map(t => topics.get(t)?.name).find(Boolean) || "Other";
    }
    return { paths:[...new Set(paths)], classify, style:path => styles.get(path) || style(path) };
  }

  function buildTree(repos, rules, assignments) {
    const root = { children: new Map(), rows: [], size: 0 };
    for (const repo of repos) {
      const path = assignments.get(repo.key) || rules.classify(repo);
      let node = root;
      let id = "";
      root.size++;
      for (const part of path.split("/")) {
        id = id ? id + "/" + part : part;
        if (!node.children.has(part)) {
          node.children.set(part, { name: part, id, children: new Map(), rows: [], size: 0 });
        }
        node = node.children.get(part);
        node.size++;
      }
      node.rows.push(repo);
    }
    const order = new Map(groups.map(([key], i) => [key, key === "Other" ? Infinity : i]));
    for (const path of rules.paths) {
      let id = "";
      for (const part of path.split("/")) {
        id = id ? id + "/" + part : part;
        if (!order.has(id)) order.set(id, order.size);
      }
    }
    function sort(node) {
      node.children = [...node.children.values()].sort((a,b) =>
        (order.get(a.id) ?? 1000) - (order.get(b.id) ?? 1000));
      node.children.forEach(sort);
    }
    sort(root);
    return root;
  }
  globalThis.repoLensRules = {
    rulesFor, buildTree, groups, catalog, style,
    topicColor: tag => tag === "lens" ? "cyan" : tag === "firefox-extension" ? "orange" : topics.get(tag)?.color
  };
})();

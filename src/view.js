(() => {
  "use strict";
  const hub = globalThis.repoLensGitHub;
  const rules = globalThis.repoLensRules;
  const library = globalThis.repoLensLibrary;
  const config = globalThis.repoLensConfig;
  const icons = {
    list: "M8 5h13 M8 12h13 M8 19h13 M3 5h.2 M3 12h.2 M3 19h.2",
    folders: "M3 5h7l2 3h9v12H3Z M6 2h6l2 3h6",
    folder: "M2 5h8l2 3h10v12H2Z",
    down: "m7 10 5 5 5-5",
    expand: "M6 9l6-6 6 6 M6 15l6 6 6-6",
    collapse: "M6 3l6 6 6-6 M6 21l6-6 6 6",
    settings: "M3 6h3m4 0h11M3 18h11m4 0h3M3 12h8m4 0h6M6 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0m5 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0m3 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0",
    move: "M3 5h7l2 3h9v5 M3 5v15h8 M14 18h8m-3-3 3 3-3 3"
  };
  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.textContent = text;
    return node;
  }
  function icon(key) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(svg.namespaceURI, "path");
    path.setAttribute("d", icons[key]);
    svg.append(path);
    return svg;
  }
  function button(key, title, action, label) {
    const b = el("button", "rl-button");
    b.type = "button";
    b.title = title;
    b.setAttribute("aria-label", title);
    if (key) b.append(icon(key));
    if (label) b.append(label);
    b.addEventListener("click", action);
    return b;
  }

  function mount(list, owner, base, first, saved, remote) {
    const key = "rl:" + owner;
    const importKey = key + ":import";
    let imported, profile;
    function setProfile(text) {
      try { imported = text ? config.decode(text,owner) : null; }
      catch { imported = null; }
      profile = rules.rulesFor(owner,undefined,remote.config,imported);
    }
    setProfile(saved[importKey]);
    const assignmentPrefix = key + ":repo:";
    const iconPrefix = key + ":icon:";
    const overrides = new Map(Object.entries(saved)
      .filter(([name]) => name.startsWith(iconPrefix))
      .map(([name,value]) => [name.slice(iconPrefix.length), value]));
    const assignments = new Map(Object.entries(saved)
      .filter(([name]) => name.startsWith(assignmentPrefix))
      .map(([name,value]) => [name.slice(assignmentPrefix.length), value]));
    const filtering = ["q", "language", "type"].some(key => !!base.searchParams.get(key));
    const storedFolds = new Map(saved[key + ":folds"] || []);
    const folds = filtering ? new Map() : storedFolds;
    let grouped = saved[key + ":grouped"] ?? (profile.paths.length > 0);
    let repos = first.repos;
    const pages = hub.pagination(first,base);
    let retryTimer;
    let controller, loading = false, complete = !first.adjacent.length, error = "";
    let closed = false;
    const root = el("section");
    root.id = "rl-root";
    const {groupBrowser, chooseIcon} = library.widgets({el,button,root,overrides,style:path => profile.style(path)});
    root.setAttribute("aria-label", "RepoLens");
    const bar = el("div");
    bar.id = "rl-toolbar";
    const brand = el("strong", "rl-brand");
    const logo = el("img", "rl-logo");
    logo.alt = "";
    logo.src = browser.runtime.getURL("icon-48.png");
    brand.append(logo, "RepoLens");
    const count = el("span", "rl-total");
    const tabs = el("div", "rl-tabs");
    const groupButton = button("folders", "Group repositories", () => switchMode(true), "Groups");
    const listButton = button("list", "Show original GitHub list", () => switchMode(false), "List");
    tabs.append(groupButton, listButton);
    const actions = el("div", "rl-actions");
    actions.append(button("expand", "Expand all groups", () => foldAll(true)),
      button("collapse", "Collapse all groups", () => foldAll(false)));
    const settings = button("settings","Profile settings · Import or export JSON",() =>
      globalThis.repoLensTransfer.open({
        el,button,root,owner,imported,source:root.dataset.rlSource,
        exportText() {
          if (filtering) throw new Error("Clear the GitHub filters before exporting.");
          if (!complete) throw new Error("Open Groups and load all pages before exporting.");
          return config.snapshot(owner,repos,profile,assignments,overrides);
        },
        async apply(data) {
          if (closed) return;
          if (data) await browser.storage.local.set({[importKey]:JSON.stringify(data)});
          else await browser.storage.local.remove(importKey);
          if (!closed && data && !grouped) switchMode(true);
        }
      }));
    settings.id = "rl-settings";
    bar.append(brand, count, settings, actions, tabs);
    const message = el("div", "rl-message");
    message.setAttribute("role", "status");
    const tree = el("div", "rl-tree");
    root.append(bar, message, tree);
    list.before(root);
    const pager = list.closest("#user-repositories-list").querySelector(".paginate-container");
    hub.paint(list);
    function failedSave() {
      message.textContent = "Could not save your local view.";
    }
    function saveFolds() {
      if (!filtering) browser.storage.local.set({ [key + ":folds"]: [...storedFolds] }).catch(failedSave);
    }
    function changes(updates) {
      let dirty = false;
      for (const [name, change] of Object.entries(updates)) {
        if (name === importKey && change.oldValue !== change.newValue) {
          setProfile(change.newValue);
          dirty = true;
          continue;
        }
        if (name.startsWith(iconPrefix)) {
          const path = name.slice(iconPrefix.length);
          if (overrides.get(path) !== change.newValue) updateIcon(path,change.newValue);
          continue;
        }
        if (!name.startsWith(assignmentPrefix)) continue;
        const id = name.slice(assignmentPrefix.length);
        if (assignments.get(id) === change.newValue) continue;
        if (change.newValue) assignments.set(id, change.newValue);
        else assignments.delete(id);
        dirty = true;
      }
      if (dirty) render();
    }
    function updateIcon(path, id) {
      if (id) overrides.set(path,id);
      else overrides.delete(path);
      const target = tree.querySelector('[data-rl-group="' + CSS.escape(path) + '"] > summary > .rl-symbol');
      if (target) target.replaceChildren(library.draw(id || profile.style(path).icon) || icon("folder"));
    }
    browser.storage.local.onChanged.addListener(changes);
    function edit(repo, trigger) {
      const dialog = el("dialog", "rl-edit");
      const form = el("form");
      const title = el("strong", "", "Move " + repo.name);
      title.id = "rl-edit-title";
      dialog.setAttribute("aria-labelledby", title.id);
      const note = el("p", "", "Only in this Firefox profile. GitHub topics stay unchanged.");
      const label = el("label", "", "Group or path");
      const input = el("input");
      input.type = "text";
      input.maxLength = 100;
      input.required = true;
      input.value = assignments.get(repo.key) || profile.classify(repo);
      input.placeholder = "Extensions / Firefox / Lens";
      const paths = new Set();
      tree.querySelectorAll("details").forEach(d => paths.add(d.dataset.rlGroup));
      input.autocomplete = "off";
      label.append(input);
      const footer = el("div", "rl-footer");
      const reset = button(null, "Restore automatic group", () => change(null), "Use default");
      reset.disabled = !assignments.has(repo.key);
      const cancel = button(null, "Cancel", () => dialog.close(), "Cancel");
      const apply = el("button", "rl-button rl-primary", "Move");
      apply.type = "submit";
      footer.append(reset, cancel, apply);
      form.append(title, note, label, groupBrowser(paths,input), footer);
      dialog.append(form);
      root.append(dialog);
      dialog.addEventListener("close", () => {
        dialog.remove();
        if (trigger.isConnected) trigger.focus();
      });
      function change(path) {
        if (path) assignments.set(repo.key, path);
        else assignments.delete(repo.key);
        const pieces = (path || profile.classify(repo)).split("/");
        while (pieces.length) {
          folds.set(pieces.join("/"), true);
          pieces.pop();
        }
        dialog.close();
        render();
        saveFolds();
        const name = assignmentPrefix + repo.key;
        const write = path ? browser.storage.local.set({ [name]: path }) : browser.storage.local.remove(name);
        write.catch(failedSave);
        tree.querySelector('[data-rl-repo="' + CSS.escape(repo.key) + '"] a')?.focus();
      }
      input.addEventListener("input", () => input.setCustomValidity(""));
      form.addEventListener("submit", e => {
        e.preventDefault();
        const parts = input.value.split("/").map(s => s.trim());
        if (!config.validPath(parts.join("/"))) {
          input.setCustomValidity("Use 1–4 non-empty names separated by /.");
          input.reportValidity();
          return;
        }
        change(parts.join("/"));
      });
      dialog.showModal();
      input.select();
    }

    function row(repo) {
      const box = el("div", "rl-row");
      box.dataset.rlRepo = repo.key;
      const body = el("div", "rl-body");
      const line = el("div", "rl-line");
      const link = el("a", "rl-name", repo.name);
      link.href = repo.href;
      line.append(link);
      for (const label of repo.labels) {
        if (label !== "Public") line.append(el("span", "rl-label", label));
      }
      if (repo.language) line.append(el("span", "rl-language", repo.language));
      body.append(line);
      if (repo.description) {
        const desc = el("div", "rl-description", repo.description);
        desc.title = repo.description;
        body.append(desc);
      }
      if (repo.topics.length) {
        const strip = el("div", "rl-topics");
        for (const topic of repo.topics) {
          const tag = el("a", "rl-tag", topic);
          tag.href = "/topics/" + topic;
          tag.dataset.rlColor = rules.topicColor(topic) || "blue";
          strip.append(tag);
        }
        body.append(strip);
      }
      const move = button("move", "Move " + repo.name + " to a group", () => edit(repo, move));
      move.classList.add("rl-move");
      box.append(body, move);
      return box;
    }

    function branch(group, defaultOpen) {
      const details = el("details", "rl-group");
      details.dataset.rlGroup = group.id;
      const info = profile.style(group.id);
      details.dataset.rlColor = info.color;
      const summary = el("summary");
      const chevron = icon("down");
      chevron.classList.add("rl-chevron");
      const mark = el("button","rl-symbol");
      mark.type = "button";
      mark.title = "Change icon for " + group.id;
      mark.setAttribute("aria-label",mark.title);
      mark.append(library.draw(overrides.get(group.id) || info.icon) || icon("folder"));
      mark.addEventListener("click", e => {
        e.preventDefault();
        e.stopPropagation();
        chooseIcon(group.id, mark, id => {
          updateIcon(group.id,id);
          const name = iconPrefix + group.id;
          const write = id ? browser.storage.local.set({[name]: id}) : browser.storage.local.remove(name);
          write.catch(failedSave);
        });
      });
      summary.append(chevron, mark, el("span", "rl-title", group.name), el("span", "rl-count", String(group.size)));
      const children = el("div", "rl-children");
      for (const repo of group.rows) children.append(row(repo));
      for (const child of group.children) children.append(branch(child, true));
      details.append(summary, children);
      details.open = folds.get(group.id) ?? defaultOpen;
      details.addEventListener("toggle", () => {
        if (!details.isConnected || details.open === (folds.get(group.id) ?? defaultOpen)) return;
        folds.set(group.id, details.open);
        saveFolds();
      });
      return details;
    }

    function foldAll(open) {
      for (const d of tree.querySelectorAll("details")) {
        folds.set(d.dataset.rlGroup, open);
        d.open = open;
      }
      saveFolds();
    }
    function status() {
      clearTimeout(retryTimer);
      root.dataset.rlSource = imported ? "imported" : Object.hasOwn(globalThis.repoLensProfile,owner) ? "local" : remote.state;
      count.textContent = grouped ? repos.length + (loading ? "+" : "") + " repos" : "";
      count.hidden = !grouped;
      message.replaceChildren();
      if (loading && grouped) {
        message.append(button(null,"Stop loading",() => {
          controller.abort();
          loading = false;
          error = "paused";
          status();
        },"Stop"));
      } else if (error && grouped) {
        const wait = pages.waitSeconds();
        if (wait) {
          message.append("GitHub rate limit. Retry in " + wait + " s.");
          retryTimer = setTimeout(status,1000);
        } else {
          const label = error === "paused" ? "Load more" : "Retry";
          message.append(error === "paused" ? "More repositories available." : "Could not load another page.");
          message.append(button(null,label,load,label));
        }
        message.append(button(null, "Show original pagination", () => switchMode(false), "Open list"));
      }
    }
    function render() {
      status();
      if (!grouped) return;
      const model = rules.buildTree(repos, profile, assignments);
      const selected = model.children.some(g => g.id === "Extensions") ? "Extensions" : model.children[0]?.id;
      tree.replaceChildren(...model.children.map(g => branch(g, filtering || g.id === selected)));
    }
    async function load() {
      if (loading || complete || closed) return;
      const task = controller = new AbortController();
      loading = true;
      error = "";
      status();
      try {
        const done = await pages.nextBatch(task.signal, all => {
          if (!task.signal.aborted) {
            const previous = repos;
            repos = all;
            if (grouped && globalThis.repoLensTree.append(tree,previous,all,profile,assignments,row,
              (group,nested) => branch(group,filtering || nested))) status();
            else render();
          }
        });
        if (!task.signal.aborted) {
          complete = done;
          if (!done) error = "paused";
        }
      } catch {
        if (!task.signal.aborted) error = "failed";
      } finally {
        if (!task.signal.aborted) {
          loading = false;
          status();
        }
      }
    }
    function switchMode(next, persist = true) {
      grouped = next;
      groupButton.setAttribute("aria-pressed", String(grouped));
      listButton.setAttribute("aria-pressed", String(!grouped));
      tree.hidden = actions.hidden = !grouped;
      list.toggleAttribute("data-rl-suppressed", grouped);
      pager?.toggleAttribute("data-rl-suppressed", grouped);
      if (persist) browser.storage.local.set({ [key + ":grouped"]: grouped }).catch(failedSave);
      if (!grouped) {
        controller?.abort();
        loading = false;
      }
      render();
      if (grouped && !error) load();
    }
    switchMode(grouped, false);
    return () => {
      closed = true;
      clearTimeout(retryTimer);
      browser.storage.local.onChanged.removeListener(changes);
      controller?.abort();
      root.remove();
      list.removeAttribute("data-rl-suppressed");
      pager?.removeAttribute("data-rl-suppressed");
      list.querySelectorAll("[data-rl-color]").forEach(t => t.removeAttribute("data-rl-color"));
    };
  }

  let state, timer;
  async function sync() {
    const url = new URL(location.href);
    const owner = hub.ownerOf(url);
    const list = owner && url.searchParams.get("tab") === "repositories" && document.querySelector(hub.listSelector);
    const signature = url.pathname + url.search;
    if (state && list === state.list && signature === state.signature &&
        list.firstElementChild === state.first && list.childElementCount === state.size) return;
    state?.stop?.();
    state = null;
    if (!list) return;
    const data = hub.extract(list, owner, url);
    if (!data) return;
    const active = state = { list, signature, first: list.firstElementChild, size: list.childElementCount };
    const [prefs,remote] = await Promise.all([
      browser.storage.local.get(null).catch(() => ({})), config.remote(owner)
    ]);
    if (state === active && list.isConnected) active.stop = mount(list, owner, url, data, prefs,remote);
  }
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(sync, 65);
  }
  const observer = new MutationObserver(records => {
    if (state && !state.list.isConnected) return schedule();
    if (records.some(r => r.target === state?.list || r.target.id === "user-repositories-list" ||
      (!state && [...r.addedNodes].some(n => n.nodeType === 1 &&
        (n.id === "user-repositories-list" || n.querySelector("#user-repositories-list")))))) schedule();
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
  for (const name of ["turbo:load", "turbo:frame-load", "turbo:render", "popstate", "pageshow"]) {
    window.addEventListener(name, schedule);
  }
  document.addEventListener("turbo:before-cache", () => {
    state?.stop?.();
    state = null;
  });
  sync();
})();

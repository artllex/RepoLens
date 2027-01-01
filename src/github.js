(() => {
  const listSelector = "#user-repositories-list ul[data-filterable-for='your-repos-filter']";
  const topicSelector = "a[href^='/topics/']";
  const batchSize = 10;
  let blockedUntil = 0;
  function ownerOf(url) {
    return url.pathname.match(/^\/([a-z0-9-]+)\/?$/i)?.[1].toLowerCase();
  }
  function pageNumber(url) {
    const n = Number(url.searchParams.get("page") || "1");
    return Number.isSafeInteger(n) && n > 0 ? n : 0;
  }
  function extract(list, owner, url) {
    const repos = [];
    for (const row of list.querySelectorAll(":scope > li[itemprop='owns']")) {
      const anchor = row.querySelector("a[itemprop~='codeRepository']");
      const parts = anchor?.getAttribute("href")?.match(/^\/([\w-]+)\/([\w.-]+)$/);
      if (!parts || parts[1].toLowerCase() !== owner) return null;
      const name = parts[2];
      const labels = Array.from(row.querySelectorAll("h3 .Label"), el => el.textContent.trim());
      const topics = Array.from(row.querySelectorAll(topicSelector), el => el.getAttribute("href").slice(8))
        .filter(t => /^[\w-]+$/.test(t));
      repos.push({
        key: name.toLowerCase(), name, href: parts[0], topics, labels,
        archived: row.classList.contains("archived") || labels.some(t => /\barchived?\b/i.test(t)),
        language: row.querySelector("[itemprop='programmingLanguage']")?.textContent.trim(),
        description: row.querySelector("[itemprop='description']")?.textContent.trim()
      });
    }
    const nav = list.closest("#user-repositories-list").querySelector(".paginate-container");
    const adjacent = ["prev", "next"].filter(rel => nav?.querySelector("a[rel='"+rel+"']"))
      .map(rel => pageNumber(url) + (rel === "prev" ? -1 : 1));
    return repos.length ? { repos, adjacent, number: pageNumber(url) } : null;
  }

  // Never follow arbitrary links or inject markup received from a second page.
  function pagination(first, base) {
    const pages = new Map([[first.number, first]]);
    const queue = new Set(first.adjacent);
    let targetSize = batchSize;
    async function nextBatch(signal, progress) {
      if (pages.size >= targetSize) targetSize += batchSize;
      while (queue.size && pages.size < targetSize) {
        if (Date.now() < blockedUntil) throw new Error("rate");
        const number = queue.values().next().value;
        const data = await fetchPage(base,number,signal);
        if (signal.aborted) return false;
        if (!data || [...pages.values()].some(p => p.repos[0].key === data.repos[0].key)) throw new Error("results");
        queue.delete(number);
        pages.set(number, data);
        for (const n of data.adjacent) if (!pages.has(n)) queue.add(n);
        const all = [...pages.values()].sort((a,b) => a.number - b.number).flatMap(p => p.repos);
        progress([...new Map(all.map(repo => [repo.key, repo])).values()]);
      }
      return queue.size === 0;
    }
    return {nextBatch, waitSeconds:() => Math.max(0, Math.ceil((blockedUntil-Date.now())/1000))};
  }
  async function fetchPage(base, number, signal) {
      const url = new URL(base);
      url.hash = "";
      url.searchParams.set("page", String(number));
      const response = await fetch(url.href, {
        credentials: "same-origin", redirect: "error", mode: "same-origin",
        signal: AbortSignal.any([signal, AbortSignal.timeout(12000)])
      });
      if (response.status === 429) {
        const retry = response.headers.get("Retry-After");
        const until = Number(retry) > 0 ? Date.now() + Number(retry)*1000 : Date.parse(retry);
        blockedUntil = until > Date.now() ? until : Date.now()+60000;
        throw new Error("rate");
      }
      if (!response.ok) throw new Error("page");
      const html = await response.text();
      if (signal.aborted) return;
      // Extract plain data from a detached document. Never attach its nodes to GitHub.
      const page = new DOMParser().parseFromString(html, "text/html");
      const list = page.querySelector(listSelector);
      return list && extract(list, ownerOf(base), url);
  }
  function paint(list) {
    for (const link of list.querySelectorAll(topicSelector)) {
      const tag = link.getAttribute("href").slice(8);
      const color = globalThis.repoLensRules.topicColor(tag);
      if (color) link.dataset.rlColor = color;
    }
  }
  globalThis.repoLensGitHub = { listSelector, ownerOf, extract, pagination, paint };
})();

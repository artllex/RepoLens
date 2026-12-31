(() => {
  "use strict";

  function append(tree, previousRepos, newRepos, profile, assignments, row, branch) {
    // Pagination reuses objects unless an earlier page or a duplicate changed the prefix.
    if (!previousRepos.length || newRepos.length <= previousRepos.length ||
        previousRepos.some((repo, i) => repo !== newRepos[i]) ||
        new Set(newRepos.map(repo => repo.key)).size !== newRepos.length) return false;

    const model = globalThis.repoLensRules.buildTree(newRepos, profile, assignments);
    const previous = new Set(previousRepos.map(repo => repo.key));
    const changes = [];
    let retained = 0;

    // Validate the existing rows in model order before touching the live tree.
    // Capturing each insertion point keeps new rows ahead of nested groups.
    function insert(parent, before, create) {
      changes.push(() => parent.insertBefore(create(), before));
    }
    function visit(parent, group, nested) {
      let next = parent.firstElementChild;
      for (const repo of group.rows) {
        if (!previous.has(repo.key)) {
          insert(parent, next, () => row(repo));
          continue;
        }
        if (next?.dataset.rlRepo !== repo.key) return false;
        retained++;
        next = next.nextElementSibling;
      }
      for (const child of group.children) {
        if (next?.dataset.rlGroup !== child.id) {
          insert(parent, next, () => branch(child, nested));
          continue;
        }
        const count = next.firstElementChild?.querySelector(".rl-count");
        const body = next.lastElementChild;
        if (!count || !body.classList.contains("rl-children") || !visit(body, child, true)) return false;
        const size = String(child.size);
        if (count.textContent !== size) changes.push(() => { count.textContent = size; });
        next = next.nextElementSibling;
      }
      return next === null;
    }

    if (!visit(tree, model, false) || retained !== previousRepos.length) return false;
    for (const change of changes) change();
    return true;
  }

  globalThis.repoLensTree = { append };
})();

(() => {
  "use strict";
  const config = globalThis.repoLensConfig;
  const labels = {
    public:"Profile owner’s groups", missing:"Automatic grouping by topic",
    invalid:"Invalid public profile. Using topics.", unavailable:"Public file unavailable. Using topics.",
    local:"Personal build", imported:"Imported file"
  };
  function open({el, button, root, owner, source, imported, exportText, apply}) {
    const dlg = el("dialog","rl-edit rl-transfer");
    const heading = el("strong","","Profile settings");
    heading.id = "rl-transfer-title";
    dlg.setAttribute("aria-labelledby", heading.id);
    const origin = el("p","","@" + owner + " · " + labels[source]);
    const hint = el("p","","Settings stay in this Firefox profile. Manual moves and icon choices take priority.");
    const imp = el("div","rl-transfer-block");
    const load = button(null,"Import JSON", choose,"Import JSON");
    const reset = button(null,"Remove imported file",() => stage(null),"Remove import");
    reset.disabled = !imported;
    const notice = el("p");
    notice.setAttribute("role","status");
    const confirm = button(null,"Apply import",save,"Apply");
    confirm.hidden = true;
    const close = button(null,"Close profile settings",() => dlg.close(),"Close");
    const footer = el("div","rl-footer");
    const download = button(null,"Export public groups",downloadFile,"Export JSON");
    const message = el("p","","Export includes only loaded public repositories and their group paths. Check the names before sharing.");
    let pending;
    const file = el("input");
    file.type = "file";
    file.accept = ".json,application/json";
    file.hidden = true;
    file.setAttribute("aria-label","Choose RepoLens JSON");
    function choose() {
      file.value = "";
      file.click();
    }
    function stage(data) {
      pending = data;
      if (data) {
        const n = Object.values(data.groups).reduce((sum,g) => sum + g.repositories.length,0);
        notice.textContent = "Apply " + n + " assignments for @" + owner + "? Only public matches will be used. This replaces any previous import.";
      } else {
        notice.textContent = "Remove this import and restore the original group rules?";
      }
      confirm.hidden = false;
    }
    file.addEventListener("change",async () => {
      const selected = file.files[0];
      if (!selected) return;
      file.value = "";
      confirm.hidden = true;
      try {
        if (selected.size > config.maxBytes) throw new Error("The file exceeds 512 KiB.");
        stage(config.decode(await selected.text(),owner));
      } catch (e) { notice.textContent = e.message; }
    });
    async function save() {
      confirm.disabled = true;
      try {
        await apply(pending);
        dlg.close();
      } catch {
        notice.textContent = "Could not save your import.";
        confirm.disabled = false;
      }
    }
    function downloadFile() {
      try {
        const text = exportText();
        const url = URL.createObjectURL(new Blob([text],{type:"application/json"}));
        const link = el("a");
        link.href = url;
        link.download = owner + ".repolens.json";
        link.click();
        setTimeout(() => URL.revokeObjectURL(url),30000);
        message.textContent = "Export requested. For a public profile, name the file .repolens.json in " + owner + "/" + owner + ".";
      } catch (e) { message.textContent = e.message; }
    }
    imp.append(load,reset,file);
    footer.append(close,confirm);
    confirm.classList.add("rl-primary");
    dlg.append(heading,origin, hint,imp,notice,download,message,footer);
    root.append(dlg);
    dlg.addEventListener("close",() => dlg.remove());
    dlg.showModal();
  }
  globalThis.repoLensTransfer = {open};
})();

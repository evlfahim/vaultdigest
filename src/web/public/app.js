const listEl = document.getElementById("list");
const proofEl = document.getElementById("proof");
const statusEl = document.getElementById("status");
const vaultInput = document.getElementById("vault");
const limitInput = document.getElementById("limit");
const staleInput = document.getElementById("staleDays");
const form = document.getElementById("controls");

let current = [];

function setStatus(msg) { statusEl.textContent = msg; }

async function load() {
  const vault = vaultInput.value.trim();
  const limit = limitInput.value || "5";
  const staleDays = staleInput.value || "30";
  setStatus("loading…");
  const params = new URLSearchParams({ limit, staleDays });
  if (vault) params.set("vault", vault);
  try {
    const res = await fetch(`/api/actions?${params}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || res.statusText);
    current = data.items || [];
    render(current, data.generatedAt);
    setStatus(`${current.length} action${current.length === 1 ? "" : "s"} · ${data.generatedAt}`);
  } catch (err) {
    listEl.innerHTML = `<div class="empty">Error: ${err.message}</div>`;
    setStatus("error");
  }
}

function render(items, _generatedAt) {
  if (!items.length) {
    listEl.innerHTML = `<div class="empty">No stale, unlinked or unreviewed notes. Vault is healthy.</div>`;
    proofEl.innerHTML = `<h2>Proof</h2><div class="empty">—</div>`;
    return;
  }
  listEl.innerHTML = items.map((p, i) => `
    <article class="card" data-path="${escapeAttr(p.path)}">
      <h2>${i + 1}. ${escapeHtml(p.path)}</h2>
      <div class="badges">${p.flags.map(f => `<span class="badge ${f}">${f}</span>`).join("")}</div>
      <div class="reason">${escapeHtml(p.reason)}</div>
      <div class="actions">
        <button data-fix="open">Open</button>
        <button class="secondary" data-fix="mark-reviewed">Mark reviewed</button>
        <button class="secondary" data-fix="add-review-tag">Add review tag</button>
        <button class="secondary" data-fix="create-backlink-stub">Create backlink stub</button>
      </div>
    </article>`).join("");
  proofEl.innerHTML = `<h2>Proof</h2><div class="empty">Select a note to see details</div>`;
  listEl.querySelectorAll(".card").forEach(card => {
    card.addEventListener("click", (e) => {
      if (e.target.tagName === "BUTTON") return;
      showProof(card.dataset.path);
    });
    card.querySelectorAll("button[data-fix]").forEach(btn => {
      btn.addEventListener("click", (e) => { e.stopPropagation(); doFix(card.dataset.path, btn.dataset.fix, btn); });
    });
  });
  if (items[0]) showProof(items[0].path);
}

function showProof(path) {
  const p = current.find(i => i.path === path);
  if (!p) return;
  proofEl.innerHTML = `<h2>Proof</h2>
    <div class="proof-row"><span class="k">path</span><span class="v">${escapeHtml(p.path)}</span></div>
    <div class="proof-row"><span class="k">age</span><span class="v">${p.ageDays}d</span></div>
    <div class="proof-row"><span class="k">links</span><span class="v">${p.linkCount} (${p.inbound} in / ${p.outbound} out)</span></div>
    <div class="proof-row"><span class="k">last review</span><span class="v">${escapeHtml(p.lastReview ?? "never")}</span></div>
    <div class="proof-row"><span class="k">reviewed</span><span class="v">${p.reviewed ? "yes" : "no"}</span></div>
    <div class="proof-row"><span class="k">flags</span><span class="v">${escapeHtml(p.flags.join(", ") || "none")}</span></div>
    <div class="proof-row"><span class="k">reason</span><span class="v">${escapeHtml(p.reason)}</span></div>
    <div id="diff" class="diff"></div>`;
}

async function doFix(path, fix, btn) {
  const vault = vaultInput.value.trim();
  btn.disabled = true;
  const orig = btn.textContent;
  btn.textContent = "…";
  try {
    const res = await fetch("/api/fix", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path, fix, vault: vault || undefined })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || res.statusText);
    await load();
    showProof(path);
    const diffEl = document.getElementById("diff");
    if (diffEl) {
      const r = data.result;
      diffEl.innerHTML = `<strong>${escapeHtml(r.fix)}</strong>: ${escapeHtml(r.diff)}` +
        (r.note ? `<div class="note">${escapeHtml(r.note)}</div>` : "") +
        (r.before != null ? `<pre class="before">${escapeHtml(r.before)}</pre>` : "") +
        (r.after != null ? `<pre class="after">${escapeHtml(r.after)}</pre>` : "");
    }
  } catch (err) {
    alert(err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = orig;
  }
}

function escapeHtml(s) { return String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c])); }
function escapeAttr(s) { return escapeHtml(s); }

form.addEventListener("submit", (e) => { e.preventDefault(); load(); });
load();

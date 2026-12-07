/* ==========================================================================
   Workshop Ledger — frontend application (vanilla JS, no build step)
   ========================================================================== */

const API = "/api";

async function apiCall(method, path, body) {
  const opts = { method, headers: {} };
  if (body !== undefined) {
    opts.headers["Content-Type"] = "application/json";
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(API + path, opts);
  let data = null;
  try { data = await res.json(); } catch (e) { /* no body */ }
  if (!res.ok) {
    const msg = (data && data.detail) ? data.detail : `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return data;
}

const api = {
  get: (path) => apiCall("GET", path),
  post: (path, body) => apiCall("POST", path, body),
  put: (path, body) => apiCall("PUT", path, body),
  del: (path) => apiCall("DELETE", path),
};

// ---------------------------------------------------------------------------
// Toast
// ---------------------------------------------------------------------------

function toast(msg, isError) {
  const root = document.getElementById("toast-root");
  const el = document.createElement("div");
  el.className = "toast" + (isError ? " error" : "");
  el.textContent = msg;
  root.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

function apiErr(e) { toast(e.message || String(e), true); }

// ---------------------------------------------------------------------------
// Modal
// ---------------------------------------------------------------------------

function closeModal() {
  document.getElementById("modal-root").innerHTML = "";
}

function openModal(title, innerHtml, wide) {
  const root = document.getElementById("modal-root");
  root.innerHTML = `
    <div class="modal-overlay" id="modal-overlay">
      <div class="modal-box ${wide ? "wide" : ""}">
        <div class="modal-title">${title}</div>
        ${innerHtml}
      </div>
    </div>
  `;
  document.getElementById("modal-overlay").addEventListener("click", (e) => {
    if (e.target.id === "modal-overlay") closeModal();
  });
}

function confirmDelete(message, onConfirm) {
  openModal("Confirm", `
    <p class="muted" style="margin-bottom:20px;">${message}</p>
    <div class="form-actions">
      <button class="btn btn-ghost" onclick="closeModal()">Cancel</button>
      <button class="btn btn-danger" id="confirm-del-btn">Delete</button>
    </div>
  `);
  document.getElementById("confirm-del-btn").addEventListener("click", async () => {
    try {
      await onConfirm();
      closeModal();
    } catch (e) { apiErr(e); }
  });
}

// ---------------------------------------------------------------------------
// Small formatting helpers
// ---------------------------------------------------------------------------

function fmtNum(n) {
  if (n === null || n === undefined) return "0";
  const num = Number(n);
  return (Math.round(num * 100) / 100).toLocaleString();
}

function fmtMoney(n) {
  return "Rs. " + fmtNum(n);
}

function fmtDate(d) {
  if (!d) return "—";
  try {
    const dt = new Date(d + "T00:00:00");
    return dt.toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });
  } catch (e) { return d; }
}

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function escapeHtml(s) {
  if (s === null || s === undefined) return "";
  return String(s).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}

function badge(text, kind) {
  return `<span class="badge badge-${kind}">${escapeHtml(text)}</span>`;
}

function gauge(remaining, reorderLevel) {
  const level = Number(remaining) || 0;
  const reorder = Number(reorderLevel) || 0;
  let pct, cls;
  if (reorder <= 0) {
    pct = level > 0 ? 70 : 0;
    cls = level > 0 ? "" : "low";
  } else {
    pct = Math.min(100, (level / (reorder * 2.5)) * 100);
    cls = level <= reorder ? "low" : (level <= reorder * 1.5 ? "mid" : "");
  }
  const tickPos = reorder > 0 ? Math.min(100, (reorder / (reorder * 2.5)) * 100) : null;
  return `
    <div class="gauge">
      <div class="gauge-track">
        <div class="gauge-fill ${cls}" style="width:${pct}%"></div>
        ${tickPos !== null ? `<div class="gauge-tick" style="left:${tickPos}%"></div>` : ""}
      </div>
      <div class="gauge-num">${fmtNum(level)}</div>
    </div>
  `;
}

function emptyState(icon, title, sub) {
  return `
    <div class="empty-state">
      <div class="empty-ico">${icon}</div>
      <div class="empty-title">${title}</div>
      <div>${sub || ""}</div>
    </div>
  `;
}

// ---------------------------------------------------------------------------
// Router
// ---------------------------------------------------------------------------

const routes = {};

function registerRoute(pattern, handler) {
  routes[pattern] = handler;
}

function matchRoute(hash) {
  const path = hash.replace(/^#\//, "").split("?")[0];
  for (const pattern in routes) {
    const parts = pattern.split("/");
    const pathParts = path.split("/");
    if (parts.length !== pathParts.length) continue;
    const params = {};
    let ok = true;
    for (let i = 0; i < parts.length; i++) {
      if (parts[i].startsWith(":")) {
        params[parts[i].slice(1)] = decodeURIComponent(pathParts[i]);
      } else if (parts[i] !== pathParts[i]) {
        ok = false; break;
      }
    }
    if (ok) return { handler: routes[pattern], params, path };
  }
  return null;
}

async function router() {
  const hash = location.hash || "#/dashboard";
  const match = matchRoute(hash);
  document.querySelectorAll(".nav-item").forEach(el => {
    el.classList.toggle("active", el.getAttribute("data-route") === match?.path.split("?")[0]);
  });
  const view = document.getElementById("view");
  if (!match) {
    view.innerHTML = emptyState("？", "Page not found", "");
    return;
  }
  view.innerHTML = `<div class="faint" style="padding:40px 0;">Loading…</div>`;
  try {
    await match.handler(match.params);
  } catch (e) {
    console.error(e);
    view.innerHTML = emptyState("⚠", "Something went wrong", escapeHtml(e.message || String(e)));
  }
}

window.addEventListener("hashchange", router);
window.addEventListener("DOMContentLoaded", router);

function setView(html) {
  document.getElementById("view").innerHTML = html;
}

function pageHeader(eyebrow, title, actionsHtml) {
  return `
    <div class="page-header">
      <div>
        <div class="page-eyebrow">${escapeHtml(eyebrow)}</div>
        <div class="page-title">${title}</div>
      </div>
      <div class="page-actions no-print">${actionsHtml || ""}</div>
    </div>
  `;
}

// Cache for dropdown option lists (groups, machines, mills, shops, items)
const cache = { groups: null, machines: null, mills: null, shops: null, items: null };

async function loadMasterData(force) {
  if (!force && cache.groups) return cache;
  const [groups, machines, mills, shops, items] = await Promise.all([
    api.get("/groups"), api.get("/machines"), api.get("/mills"), api.get("/shops"), api.get("/items")
  ]);
  cache.groups = groups; cache.machines = machines; cache.mills = mills; cache.shops = shops; cache.items = items;
  return cache;
}

function optionList(items, valueKey, labelFn, selected) {
  return items.map(it => `<option value="${it[valueKey]}" ${selected == it[valueKey] ? "selected" : ""}>${escapeHtml(labelFn(it))}</option>`).join("");
}

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------

registerRoute("dashboard", async () => {
  const d = await api.get("/dashboard");
  const t = d.totals;

  const lowStockRows = d.low_stock.length ? d.low_stock.map(it => `
    <tr class="row-link" onclick="location.hash='#/item/${it.item_id}'">
      <td>${escapeHtml(it.item_name)} ${it.brand ? `<span class="faint">— ${escapeHtml(it.brand)}</span>` : ""}</td>
      <td><span class="badge badge-muted">${escapeHtml(it.group_name)}</span></td>
      <td class="num">${fmtNum(it.reorder_level)} ${escapeHtml(it.unit)}</td>
      <td>${gauge(it.remaining, it.reorder_level)}</td>
    </tr>
  `).join("") : `<tr><td colspan="4" class="faint" style="text-align:center;padding:20px;">All items are above their reorder level.</td></tr>`;

  const recentBillsRows = d.recent_bills.length ? d.recent_bills.map(b => `
    <tr class="row-link" onclick="location.hash='#/bill/${b.id}'">
      <td>${fmtDate(b.bill_date)}</td>
      <td>${escapeHtml(b.shop_name)}</td>
      <td class="faint">${escapeHtml(b.bill_no || "—")}</td>
      <td class="num">${fmtMoney(b.total_amount)}</td>
    </tr>
  `).join("") : `<tr><td colspan="4" class="faint" style="text-align:center;padding:16px;">No purchases recorded yet.</td></tr>`;

  const recentUsageRows = d.recent_usage.length ? d.recent_usage.map(u => `
    <tr>
      <td>${fmtDate(u.usage_date)}</td>
      <td>${escapeHtml(u.item_name)}</td>
      <td class="num">${fmtNum(u.qty)} ${escapeHtml(u.unit)}</td>
      <td>${escapeHtml(u.machine_name)}</td>
    </tr>
  `).join("") : `<tr><td colspan="4" class="faint" style="text-align:center;padding:16px;">No usage recorded yet.</td></tr>`;

  setView(`
    ${pageHeader("Overview", "Dashboard", `
      <a href="#/bill/new" class="btn btn-primary">＋ New Bill</a>
      <a href="#/usage/new" class="btn">↓ Record Usage</a>
    `)}

    <div class="stat-grid">
      <div class="stat-tile">
        <div class="stat-label">Items Tracked</div>
        <div class="stat-value">${t.item_count}</div>
        <div class="stat-sub">${t.group_count} groups</div>
      </div>
      <div class="stat-tile">
        <div class="stat-label">Low Stock</div>
        <div class="stat-value ${d.low_stock.length ? "rust" : "teal"}">${d.low_stock.length}</div>
        <div class="stat-sub">below reorder level</div>
      </div>
      <div class="stat-tile">
        <div class="stat-label">Outstanding Loans</div>
        <div class="stat-value ${d.outstanding_loans_count ? "amber" : ""}">${d.outstanding_loans_count}</div>
        <div class="stat-sub">${fmtNum(d.outstanding_loan_qty)} units out with mills</div>
      </div>
      <div class="stat-tile">
        <div class="stat-label">Machines / Mills</div>
        <div class="stat-value">${t.machine_count} <span class="faint" style="font-size:15px;">/ ${t.mill_count}</span></div>
        <div class="stat-sub">registered locations</div>
      </div>
    </div>

    <div class="card">
      <div class="card-title">⚠ Low Stock Items <a href="#/reports/items" class="btn btn-ghost btn-sm">View full report</a></div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Item</th><th>Group</th><th class="num">Reorder At</th><th>Stock Level</th></tr></thead>
          <tbody>${lowStockRows}</tbody>
        </table>
      </div>
    </div>

    <div class="form-grid" style="align-items:start;">
      <div class="card mb-0">
        <div class="card-title">Recent Purchases <a href="#/bills" class="btn btn-ghost btn-sm">All bills</a></div>
        <div class="table-wrap">
          <table><thead><tr><th>Date</th><th>Shop</th><th>Bill #</th><th class="num">Amount</th></tr></thead>
          <tbody>${recentBillsRows}</tbody></table>
        </div>
      </div>
      <div class="card mb-0">
        <div class="card-title">Recent Usage</div>
        <div class="table-wrap">
          <table><thead><tr><th>Date</th><th>Item</th><th class="num">Qty</th><th>Machine</th></tr></thead>
          <tbody>${recentUsageRows}</tbody></table>
        </div>
      </div>
    </div>
  `);
});

// ---------------------------------------------------------------------------
// Setup: Item Groups
// ---------------------------------------------------------------------------

registerRoute("setup/groups", async () => {
  const groups = await api.get("/groups");
  const rows = groups.length ? groups.map(g => `
    <tr>
      <td>${escapeHtml(g.name)}</td>
      <td class="num">${g.item_count}</td>
      <td class="num no-print">
        <button class="btn btn-ghost btn-sm" onclick="editGroupModal(${g.id}, '${escapeHtml(g.name).replace(/'/g, "\\'")}')">Edit</button>
        <button class="btn btn-ghost btn-sm" onclick="deleteGroup(${g.id})">Delete</button>
      </td>
    </tr>
  `).join("") : `<tr><td colspan="3">${emptyState("◆", "No item groups yet", "Create groups like Nuts, Rolla, Chani to organize your items.")}</td></tr>`;

  setView(`
    ${pageHeader("Setup", "Item Groups", `<button class="btn btn-primary" onclick="editGroupModal()">＋ New Group</button>`)}
    <div class="card">
      <div class="table-wrap">
        <table><thead><tr><th>Group Name</th><th class="num">Items</th><th class="num no-print">Actions</th></tr></thead>
        <tbody>${rows}</tbody></table>
      </div>
    </div>
  `);
});

function editGroupModal(id, name) {
  openModal(id ? "Edit Group" : "New Item Group", `
    <div class="field field-full">
      <label>Group Name</label>
      <input id="g-name" type="text" placeholder="e.g. Nuts, Rolla, Chani" value="${name ? escapeHtml(name) : ""}">
    </div>
    <div class="form-actions">
      <button class="btn btn-ghost" onclick="closeModal()">Cancel</button>
      <button class="btn btn-primary" id="g-save">Save</button>
    </div>
  `);
  document.getElementById("g-name").focus();
  document.getElementById("g-save").addEventListener("click", async () => {
    const name = document.getElementById("g-name").value.trim();
    if (!name) { toast("Group name is required", true); return; }
    try {
      if (id) await api.put(`/groups/${id}`, { name });
      else await api.post("/groups", { name });
      closeModal();
      toast(id ? "Group updated" : "Group created");
      router();
    } catch (e) { apiErr(e); }
  });
}

function deleteGroup(id) {
  confirmDelete("Delete this group? Groups with items in them cannot be deleted.", async () => {
    await api.del(`/groups/${id}`);
    toast("Group deleted");
    router();
  });
}

// ---------------------------------------------------------------------------
// Setup: Items
// ---------------------------------------------------------------------------

registerRoute("setup/items", async () => {
  const md = await loadMasterData(true);
  const rows = md.items.length ? md.items.map(it => `
    <tr>
      <td>${escapeHtml(it.name)}</td>
      <td class="muted">${escapeHtml(it.brand || "—")}</td>
      <td><span class="badge badge-muted">${escapeHtml(it.group_name)}</span></td>
      <td>${escapeHtml(it.unit)}</td>
      <td class="num">${fmtNum(it.reorder_level)}</td>
      <td class="num no-print">
        <button class="btn btn-ghost btn-sm" onclick='editItemModal(${JSON.stringify(it).replace(/'/g, "&#39;")})'>Edit</button>
        <button class="btn btn-ghost btn-sm" onclick="deleteItem(${it.id})">Remove</button>
      </td>
    </tr>
  `).join("") : `<tr><td colspan="6">${emptyState("◆", "No items yet", "Add items with brand and group, e.g. Hex Nut M10 — Tata, under group Nuts.")}</td></tr>`;

  setView(`
    ${pageHeader("Setup", "Items", `<button class="btn btn-primary" ${md.groups.length ? "" : "disabled"} onclick="editItemModal()">＋ New Item</button>`)}
    ${!md.groups.length ? `<div class="card"><span class="muted">Create at least one <a href="#/setup/groups" style="color:var(--amber)">item group</a> first.</span></div>` : ""}
    <div class="card">
      <div class="table-wrap">
        <table><thead><tr><th>Item Name</th><th>Brand</th><th>Group</th><th>Unit</th><th class="num">Reorder Level</th><th class="num no-print">Actions</th></tr></thead>
        <tbody>${rows}</tbody></table>
      </div>
    </div>
  `);
});

function editItemModal(item) {
  const groups = cache.groups || [];
  const units = ["pcs", "kg", "g", "l", "ml", "m", "ft", "box", "roll", "set", "pair"];
  openModal(item ? "Edit Item" : "New Item", `
    <div class="form-grid">
      <div class="field field-full">
        <label>Item Name</label>
        <input id="i-name" type="text" placeholder="e.g. Hex Nut M10" value="${item ? escapeHtml(item.name) : ""}">
      </div>
      <div class="field">
        <label>Brand</label>
        <input id="i-brand" type="text" placeholder="e.g. Tata" value="${item ? escapeHtml(item.brand || "") : ""}">
      </div>
      <div class="field">
        <label>Group</label>
        <select id="i-group">${optionList(groups, "id", g => g.name, item ? item.group_id : null)}</select>
      </div>
      <div class="field">
        <label>Unit</label>
        <select id="i-unit">${units.map(u => `<option value="${u}" ${item && item.unit === u ? "selected" : ""}>${u}</option>`).join("")}</select>
      </div>
      <div class="field">
        <label>Reorder Level</label>
        <input id="i-reorder" type="number" min="0" step="any" placeholder="0" value="${item ? item.reorder_level : 0}">
      </div>
    </div>
    <div class="field-hint" style="margin-top:6px;">You'll get a low-stock flag once remaining quantity drops to or below this level. Leave 0 to disable.</div>
    <div class="form-actions">
      <button class="btn btn-ghost" onclick="closeModal()">Cancel</button>
      <button class="btn btn-primary" id="i-save">Save</button>
    </div>
  `);
  document.getElementById("i-save").addEventListener("click", async () => {
    const payload = {
      name: document.getElementById("i-name").value.trim(),
      brand: document.getElementById("i-brand").value.trim(),
      group_id: Number(document.getElementById("i-group").value),
      unit: document.getElementById("i-unit").value,
      reorder_level: Number(document.getElementById("i-reorder").value) || 0,
    };
    if (!payload.name) { toast("Item name is required", true); return; }
    try {
      if (item) await api.put(`/items/${item.id}`, payload);
      else await api.post("/items", payload);
      closeModal();
      toast(item ? "Item updated" : "Item created");
      router();
    } catch (e) { apiErr(e); }
  });
}

function deleteItem(id) {
  confirmDelete("Remove this item? It will be hidden from active lists but its history is kept.", async () => {
    await api.del(`/items/${id}`);
    toast("Item removed");
    router();
  });
}

// ---------------------------------------------------------------------------
// Setup: Machines
// ---------------------------------------------------------------------------

registerRoute("setup/machines", async () => {
  const machines = await api.get("/machines");
  const rows = machines.length ? machines.map(m => `
    <tr>
      <td>${escapeHtml(m.name)}</td>
      <td class="muted">${escapeHtml(m.location || "—")}</td>
      <td class="num no-print">
        <button class="btn btn-ghost btn-sm" onclick='editMachineModal(${JSON.stringify(m).replace(/'/g, "&#39;")})'>Edit</button>
        <button class="btn btn-ghost btn-sm" onclick="deleteMachine(${m.id})">Remove</button>
      </td>
    </tr>
  `).join("") : `<tr><td colspan="3">${emptyState("◆", "No machines yet", "Add the machines or places where items get used.")}</td></tr>`;

  setView(`
    ${pageHeader("Setup", "Machines / Places", `<button class="btn btn-primary" onclick="editMachineModal()">＋ New Machine</button>`)}
    <div class="card">
      <div class="table-wrap">
        <table><thead><tr><th>Name</th><th>Location</th><th class="num no-print">Actions</th></tr></thead>
        <tbody>${rows}</tbody></table>
      </div>
    </div>
  `);
});

function editMachineModal(m) {
  openModal(m ? "Edit Machine" : "New Machine / Place", `
    <div class="form-grid">
      <div class="field field-full">
        <label>Name</label>
        <input id="m-name" type="text" placeholder="e.g. Lathe Machine 1" value="${m ? escapeHtml(m.name) : ""}">
      </div>
      <div class="field field-full">
        <label>Location (optional)</label>
        <input id="m-location" type="text" placeholder="e.g. Bay 2 / Compressor Room" value="${m ? escapeHtml(m.location || "") : ""}">
      </div>
    </div>
    <div class="form-actions">
      <button class="btn btn-ghost" onclick="closeModal()">Cancel</button>
      <button class="btn btn-primary" id="m-save">Save</button>
    </div>
  `);
  document.getElementById("m-save").addEventListener("click", async () => {
    const payload = { name: document.getElementById("m-name").value.trim(), location: document.getElementById("m-location").value.trim() };
    if (!payload.name) { toast("Name is required", true); return; }
    try {
      if (m) await api.put(`/machines/${m.id}`, payload);
      else await api.post("/machines", payload);
      closeModal(); toast(m ? "Machine updated" : "Machine created"); router();
    } catch (e) { apiErr(e); }
  });
}

function deleteMachine(id) {
  confirmDelete("Remove this machine/place?", async () => {
    await api.del(`/machines/${id}`);
    toast("Removed"); router();
  });
}

// ---------------------------------------------------------------------------
// Setup: Neighboring Mills
// ---------------------------------------------------------------------------

registerRoute("setup/mills", async () => {
  const mills = await api.get("/mills");
  const rows = mills.length ? mills.map(m => `
    <tr>
      <td>${escapeHtml(m.name)}</td>
      <td class="muted">${escapeHtml(m.contact || "—")}</td>
      <td class="muted">${escapeHtml(m.notes || "—")}</td>
      <td class="num no-print">
        <button class="btn btn-ghost btn-sm" onclick='editMillModal(${JSON.stringify(m).replace(/'/g, "&#39;")})'>Edit</button>
        <button class="btn btn-ghost btn-sm" onclick="deleteMill(${m.id})">Remove</button>
      </td>
    </tr>
  `).join("") : `<tr><td colspan="4">${emptyState("◆", "No neighboring mills yet", "Add mills you sometimes lend tools/items to.")}</td></tr>`;

  setView(`
    ${pageHeader("Setup", "Neighboring Mills", `<button class="btn btn-primary" onclick="editMillModal()">＋ New Mill</button>`)}
    <div class="card">
      <div class="table-wrap">
        <table><thead><tr><th>Name</th><th>Contact</th><th>Notes</th><th class="num no-print">Actions</th></tr></thead>
        <tbody>${rows}</tbody></table>
      </div>
    </div>
  `);
});

function editMillModal(m) {
  openModal(m ? "Edit Mill" : "New Neighboring Mill", `
    <div class="form-grid">
      <div class="field field-full">
        <label>Mill Name</label>
        <input id="mill-name" type="text" placeholder="e.g. XYZ Flour Mill" value="${m ? escapeHtml(m.name) : ""}">
      </div>
      <div class="field field-full">
        <label>Contact (optional)</label>
        <input id="mill-contact" type="text" placeholder="Phone / person" value="${m ? escapeHtml(m.contact || "") : ""}">
      </div>
      <div class="field field-full">
        <label>Notes (optional)</label>
        <input id="mill-notes" type="text" placeholder="Address, notes..." value="${m ? escapeHtml(m.notes || "") : ""}">
      </div>
    </div>
    <div class="form-actions">
      <button class="btn btn-ghost" onclick="closeModal()">Cancel</button>
      <button class="btn btn-primary" id="mill-save">Save</button>
    </div>
  `);
  document.getElementById("mill-save").addEventListener("click", async () => {
    const payload = {
      name: document.getElementById("mill-name").value.trim(),
      contact: document.getElementById("mill-contact").value.trim(),
      notes: document.getElementById("mill-notes").value.trim(),
    };
    if (!payload.name) { toast("Name is required", true); return; }
    try {
      if (m) await api.put(`/mills/${m.id}`, payload);
      else await api.post("/mills", payload);
      closeModal(); toast(m ? "Mill updated" : "Mill added"); router();
    } catch (e) { apiErr(e); }
  });
}

function deleteMill(id) {
  confirmDelete("Remove this mill?", async () => {
    await api.del(`/mills/${id}`);
    toast("Removed"); router();
  });
}

// ---------------------------------------------------------------------------
// Setup: Shops
// ---------------------------------------------------------------------------

registerRoute("setup/shops", async () => {
  const shops = await api.get("/shops");
  const rows = shops.length ? shops.map(s => `
    <tr>
      <td>${escapeHtml(s.name)}</td>
      <td class="muted">${escapeHtml(s.contact || "—")}</td>
      <td class="num no-print">
        <button class="btn btn-ghost btn-sm" onclick='editShopModal(${JSON.stringify(s).replace(/'/g, "&#39;")})'>Edit</button>
        <button class="btn btn-ghost btn-sm" onclick="deleteShop(${s.id})">Remove</button>
      </td>
    </tr>
  `).join("") : `<tr><td colspan="3">${emptyState("◆", "No shops yet", "Add the hardware shops you buy from.")}</td></tr>`;

  setView(`
    ${pageHeader("Setup", "Shops / Suppliers", `<button class="btn btn-primary" onclick="editShopModal()">＋ New Shop</button>`)}
    <div class="card">
      <div class="table-wrap">
        <table><thead><tr><th>Shop Name</th><th>Contact</th><th class="num no-print">Actions</th></tr></thead>
        <tbody>${rows}</tbody></table>
      </div>
    </div>
  `);
});

function editShopModal(s) {
  openModal(s ? "Edit Shop" : "New Shop", `
    <div class="form-grid">
      <div class="field field-full">
        <label>Shop Name</label>
        <input id="s-name" type="text" placeholder="e.g. ABC Hardware Store" value="${s ? escapeHtml(s.name) : ""}">
      </div>
      <div class="field field-full">
        <label>Contact (optional)</label>
        <input id="s-contact" type="text" placeholder="Phone" value="${s ? escapeHtml(s.contact || "") : ""}">
      </div>
    </div>
    <div class="form-actions">
      <button class="btn btn-ghost" onclick="closeModal()">Cancel</button>
      <button class="btn btn-primary" id="s-save">Save</button>
    </div>
  `);
  document.getElementById("s-save").addEventListener("click", async () => {
    const payload = { name: document.getElementById("s-name").value.trim(), contact: document.getElementById("s-contact").value.trim() };
    if (!payload.name) { toast("Name is required", true); return; }
    try {
      if (s) await api.put(`/shops/${s.id}`, payload);
      else await api.post("/shops", payload);
      closeModal(); toast(s ? "Shop updated" : "Shop added"); router();
    } catch (e) { apiErr(e); }
  });
}

function deleteShop(id) {
  confirmDelete("Remove this shop?", async () => {
    await api.del(`/shops/${id}`);
    toast("Removed"); router();
  });
}

// ---------------------------------------------------------------------------
// New Purchase Bill
// ---------------------------------------------------------------------------

let billLineSeq = 0;

registerRoute("bill/new", async () => {
  const md = await loadMasterData(true);
  billLineSeq = 0;

  setView(`
    ${pageHeader("Daily Entry", "New Purchase Bill", "")}
    <div class="card" style="max-width:760px;">
      ${!md.shops.length || !md.items.length ? `<div class="muted" style="margin-bottom:16px;">
        ${!md.shops.length ? `Add a <a href="#/setup/shops" style="color:var(--amber)">shop</a> first. ` : ""}
        ${!md.items.length ? `Add at least one <a href="#/setup/items" style="color:var(--amber)">item</a> first.` : ""}
      </div>` : ""}
      <div class="form-grid cols-3">
        <div class="field">
          <label>Shop</label>
          <select id="b-shop">${optionList(md.shops, "id", s => s.name)}</select>
        </div>
        <div class="field">
          <label>Bill Date</label>
          <input id="b-date" type="date" value="${todayStr()}">
        </div>
        <div class="field">
          <label>Bill No. (optional)</label>
          <input id="b-no" type="text" placeholder="e.g. 1042">
        </div>
      </div>

      <div class="section-title">Items Purchased</div>
      <div class="line-items" id="bill-lines"></div>
      <button class="btn btn-ghost btn-sm" onclick="addBillLine()">＋ Add Line</button>

      <div class="line-total-bar">
        <span class="muted" style="font-family:var(--font-body);font-size:13px;">Bill Total</span>
        <span id="bill-total">Rs. 0</span>
      </div>

      <div class="field field-full" style="margin-top:14px;">
        <label>Note (optional)</label>
        <input id="b-note" type="text" placeholder="Any remarks">
      </div>

      <div class="form-actions">
        <button class="btn btn-ghost" onclick="location.hash='#/dashboard'">Cancel</button>
        <button class="btn btn-primary" id="b-save" ${!md.shops.length || !md.items.length ? "disabled" : ""}>Save Bill</button>
      </div>
    </div>
  `);
  if (md.items.length) addBillLine();

  document.getElementById("b-save").addEventListener("click", saveBill);
});

function addBillLine() {
  billLineSeq++;
  const id = billLineSeq;
  const wrap = document.getElementById("bill-lines");
  const div = document.createElement("div");
  div.className = "line-item-row";
  div.id = `bline-${id}`;
  div.innerHTML = `
    <div class="field">
      <label>Item</label>
      <select class="bl-item" onchange="recalcBillTotal()">${optionList(cache.items, "id", it => `${it.name}${it.brand ? " — " + it.brand : ""} (${it.group_name})`)}</select>
    </div>
    <div class="field">
      <label>Qty</label>
      <input class="bl-qty" type="number" min="0" step="any" value="1" oninput="recalcBillTotal()">
    </div>
    <div class="field">
      <label>Unit Price</label>
      <input class="bl-price" type="number" min="0" step="any" value="0" oninput="recalcBillTotal()">
    </div>
    <button class="line-remove" onclick="document.getElementById('bline-${id}').remove(); recalcBillTotal();" title="Remove line">✕</button>
  `;
  wrap.appendChild(div);
  recalcBillTotal();
}

function recalcBillTotal() {
  let total = 0;
  document.querySelectorAll("#bill-lines .line-item-row").forEach(row => {
    const qty = Number(row.querySelector(".bl-qty").value) || 0;
    const price = Number(row.querySelector(".bl-price").value) || 0;
    total += qty * price;
  });
  const el = document.getElementById("bill-total");
  if (el) el.textContent = fmtMoney(total);
}

async function saveBill() {
  const rows = [...document.querySelectorAll("#bill-lines .line-item-row")];
  if (!rows.length) { toast("Add at least one item line", true); return; }
  const items = rows.map(row => ({
    item_id: Number(row.querySelector(".bl-item").value),
    qty: Number(row.querySelector(".bl-qty").value) || 0,
    unit_price: Number(row.querySelector(".bl-price").value) || 0,
  })).filter(l => l.qty > 0);
  if (!items.length) { toast("Line quantities must be greater than 0", true); return; }

  const payload = {
    shop_id: Number(document.getElementById("b-shop").value),
    bill_date: document.getElementById("b-date").value,
    bill_no: document.getElementById("b-no").value.trim(),
    note: document.getElementById("b-note").value.trim(),
    items,
  };
  try {
    const bill = await api.post("/bills", payload);
    toast("Bill saved — stock updated");
    location.hash = `#/bill/${bill.id}`;
  } catch (e) { apiErr(e); }
}

// ---------------------------------------------------------------------------
// Bill History + Bill detail (printable)
// ---------------------------------------------------------------------------

registerRoute("bills", async () => {
  renderBillsList();
});

async function renderBillsList(dateFrom, dateTo) {
  let q = "";
  if (dateFrom || dateTo) {
    const params = new URLSearchParams();
    if (dateFrom) params.set("date_from", dateFrom);
    if (dateTo) params.set("date_to", dateTo);
    q = "?" + params.toString();
  }
  const bills = await api.get("/bills" + q);
  const rows = bills.length ? bills.map(b => `
    <tr class="row-link" onclick="location.hash='#/bill/${b.id}'">
      <td>${fmtDate(b.bill_date)}</td>
      <td>${escapeHtml(b.shop_name)}</td>
      <td class="faint">${escapeHtml(b.bill_no || "—")}</td>
      <td class="num">${fmtMoney(b.total_amount)}</td>
    </tr>
  `).join("") : `<tr><td colspan="4">${emptyState("▧", "No bills recorded", "")}</td></tr>`;

  setView(`
    ${pageHeader("Reports", "Purchase Bill History", `<a href="#/bill/new" class="btn btn-primary">＋ New Bill</a>`)}
    <div class="filter-bar">
      <input type="date" id="bf-from" value="${dateFrom || ""}">
      <span class="faint">to</span>
      <input type="date" id="bf-to" value="${dateTo || ""}">
      <button class="btn btn-sm" onclick="renderBillsList(document.getElementById('bf-from').value, document.getElementById('bf-to').value)">Filter</button>
      <button class="btn btn-ghost btn-sm" onclick="renderBillsList()">Clear</button>
    </div>
    <div class="card">
      <div class="table-wrap">
        <table><thead><tr><th>Date</th><th>Shop</th><th>Bill #</th><th class="num">Amount</th></tr></thead>
        <tbody>${rows}</tbody></table>
      </div>
    </div>
  `);
}

registerRoute("bill/:id", async (params) => {
  const bill = await api.get(`/bills/${params.id}`);
  const rows = bill.items.map(l => `
    <tr>
      <td>${escapeHtml(l.item_name)}${l.brand ? ` <span class="faint">— ${escapeHtml(l.brand)}</span>` : ""}</td>
      <td><span class="badge badge-muted">${escapeHtml(l.group_name)}</span></td>
      <td class="num">${fmtNum(l.qty)} ${escapeHtml(l.unit)}</td>
      <td class="num">${fmtMoney(l.unit_price)}</td>
      <td class="num">${fmtMoney(l.qty * l.unit_price)}</td>
    </tr>
  `).join("");
  const total = bill.items.reduce((s, l) => s + l.qty * l.unit_price, 0);

  setView(`
    ${pageHeader("Purchase Bill", `Bill ${bill.bill_no ? "#" + escapeHtml(bill.bill_no) : "#" + bill.id}`, `
      <button class="btn" onclick="window.print()">🖨 Print</button>
      <button class="btn btn-danger" onclick="deleteBillConfirm(${bill.id})">Delete</button>
    `)}
    <div class="card">
      <div class="print-only" style="margin-bottom:14px;">
        <div style="font-family:var(--font-display);font-weight:700;font-size:18px;">Workshop Ledger — Purchase Voucher</div>
      </div>
      <div class="form-grid cols-3" style="margin-bottom:20px;">
        <div><div class="stat-label">Shop</div><div>${escapeHtml(bill.shop_name)}</div></div>
        <div><div class="stat-label">Date</div><div>${fmtDate(bill.bill_date)}</div></div>
        <div><div class="stat-label">Bill No.</div><div>${escapeHtml(bill.bill_no || "—")}</div></div>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Item</th><th>Group</th><th class="num">Qty</th><th class="num">Unit Price</th><th class="num">Line Total</th></tr></thead>
          <tbody>${rows}</tbody>
          <tfoot><tr><td colspan="4" style="text-align:right;font-weight:700;padding:12px;">Total</td><td class="num" style="font-weight:700;font-family:var(--font-mono);">${fmtMoney(total)}</td></tr></tfoot>
        </table>
      </div>
      ${bill.note ? `<div class="section-title">Note</div><div class="muted">${escapeHtml(bill.note)}</div>` : ""}
    </div>
  `);
});

function deleteBillConfirm(id) {
  confirmDelete("Delete this bill? This will remove it from purchase history and reduce stock accordingly.", async () => {
    await api.del(`/bills/${id}`);
    toast("Bill deleted");
    location.hash = "#/bills";
  });
}

// ---------------------------------------------------------------------------
// Record Usage
// ---------------------------------------------------------------------------

registerRoute("usage/new", async () => {
  const md = await loadMasterData(true);
  const recent = await api.get("/usage");

  setView(`
    ${pageHeader("Daily Entry", "Record Usage", "")}
    <div class="form-grid" style="align-items:start;">
      <div class="card mb-0">
        ${!md.items.length || !md.machines.length ? `<div class="muted" style="margin-bottom:16px;">
          ${!md.items.length ? `Add an <a href="#/setup/items" style="color:var(--amber)">item</a> first. ` : ""}
          ${!md.machines.length ? `Add a <a href="#/setup/machines" style="color:var(--amber)">machine</a> first.` : ""}
        </div>` : ""}
        <div class="form-grid cols-1">
          <div class="field">
            <label>Item Used</label>
            <select id="u-item">${optionList(md.items, "id", it => `${it.name}${it.brand ? " — " + it.brand : ""} (${it.group_name})`)}</select>
          </div>
          <div class="field">
            <label>Quantity</label>
            <input id="u-qty" type="number" min="0" step="any" value="1">
          </div>
          <div class="field">
            <label>Machine / Place</label>
            <select id="u-machine">${optionList(md.machines, "id", m => m.name)}</select>
          </div>
          <div class="field">
            <label>Date</label>
            <input id="u-date" type="date" value="${todayStr()}">
          </div>
          <div class="field">
            <label>Used By (optional)</label>
            <input id="u-by" type="text" placeholder="Worker name">
          </div>
          <div class="field">
            <label>Note (optional)</label>
            <input id="u-note" type="text" placeholder="Any remarks">
          </div>
        </div>
        <div class="form-actions">
          <button class="btn btn-ghost" onclick="location.hash='#/dashboard'">Cancel</button>
          <button class="btn btn-primary" id="u-save" ${!md.items.length || !md.machines.length ? "disabled" : ""}>Record Usage</button>
        </div>
      </div>

      <div class="card mb-0">
        <div class="card-title">Recent Usage Entries</div>
        <div class="table-wrap">
          <table><thead><tr><th>Date</th><th>Item</th><th class="num">Qty</th><th>Machine</th><th class="no-print"></th></tr></thead>
          <tbody id="usage-recent-rows">${renderUsageRows(recent.slice(0, 8))}</tbody></table>
        </div>
      </div>
    </div>
  `);

  document.getElementById("u-save")?.addEventListener("click", async () => {
    const payload = {
      item_id: Number(document.getElementById("u-item").value),
      machine_id: Number(document.getElementById("u-machine").value),
      qty: Number(document.getElementById("u-qty").value) || 0,
      usage_date: document.getElementById("u-date").value,
      used_by: document.getElementById("u-by").value.trim(),
      note: document.getElementById("u-note").value.trim(),
    };
    if (payload.qty <= 0) { toast("Quantity must be greater than 0", true); return; }
    try {
      await api.post("/usage", payload);
      toast("Usage recorded — stock updated");
      router();
    } catch (e) { apiErr(e); }
  });
});

function renderUsageRows(list) {
  if (!list.length) return `<tr><td colspan="5" class="faint" style="text-align:center;padding:16px;">No usage recorded yet.</td></tr>`;
  return list.map(u => `
    <tr>
      <td>${fmtDate(u.usage_date)}</td>
      <td>${escapeHtml(u.item_name)}</td>
      <td class="num">${fmtNum(u.qty)} ${escapeHtml(u.unit)}</td>
      <td>${escapeHtml(u.machine_name)}</td>
      <td class="num no-print"><button class="btn btn-ghost btn-sm" onclick="deleteUsage(${u.id})">✕</button></td>
    </tr>
  `).join("");
}

function deleteUsage(id) {
  confirmDelete("Delete this usage entry? This will restore the quantity to stock.", async () => {
    await api.del(`/usage/${id}`);
    toast("Usage entry deleted");
    router();
  });
}

// ---------------------------------------------------------------------------
// Lend Items (New Loan)
// ---------------------------------------------------------------------------

let loanLineSeq = 0;

registerRoute("loan/new", async () => {
  const md = await loadMasterData(true);
  loanLineSeq = 0;

  setView(`
    ${pageHeader("Daily Entry", "Lend Items to a Mill", "")}
    <div class="card" style="max-width:720px;">
      ${!md.mills.length || !md.items.length ? `<div class="muted" style="margin-bottom:16px;">
        ${!md.mills.length ? `Add a <a href="#/setup/mills" style="color:var(--amber)">neighboring mill</a> first. ` : ""}
        ${!md.items.length ? `Add at least one <a href="#/setup/items" style="color:var(--amber)">item</a> first.` : ""}
      </div>` : ""}
      <div class="form-grid">
        <div class="field">
          <label>Neighboring Mill</label>
          <select id="l-mill">${optionList(md.mills, "id", m => m.name)}</select>
        </div>
        <div class="field">
          <label>Date</label>
          <input id="l-date" type="date" value="${todayStr()}">
        </div>
      </div>

      <div class="section-title">Items Being Lent</div>
      <div class="line-items" id="loan-lines"></div>
      <button class="btn btn-ghost btn-sm" onclick="addLoanLine()">＋ Add Line</button>

      <div class="field field-full" style="margin-top:14px;">
        <label>Note (optional)</label>
        <input id="l-note" type="text" placeholder="Reason, expected return date, etc.">
      </div>

      <div class="form-actions">
        <button class="btn btn-ghost" onclick="location.hash='#/dashboard'">Cancel</button>
        <button class="btn btn-primary" id="l-save" ${!md.mills.length || !md.items.length ? "disabled" : ""}>Save Loan</button>
      </div>
    </div>
  `);
  if (md.items.length) addLoanLine();
  document.getElementById("l-save")?.addEventListener("click", saveLoan);
});

function addLoanLine() {
  loanLineSeq++;
  const id = loanLineSeq;
  const wrap = document.getElementById("loan-lines");
  const div = document.createElement("div");
  div.className = "line-item-row no-price";
  div.id = `lline-${id}`;
  div.innerHTML = `
    <div class="field">
      <label>Item</label>
      <select class="ll-item">${optionList(cache.items, "id", it => `${it.name}${it.brand ? " — " + it.brand : ""} (${it.group_name})`)}</select>
    </div>
    <div class="field">
      <label>Qty</label>
      <input class="ll-qty" type="number" min="0" step="any" value="1">
    </div>
    <button class="line-remove" onclick="document.getElementById('lline-${id}').remove();" title="Remove line">✕</button>
  `;
  wrap.appendChild(div);
}

async function saveLoan() {
  const rows = [...document.querySelectorAll("#loan-lines .line-item-row")];
  if (!rows.length) { toast("Add at least one item line", true); return; }
  const items = rows.map(row => ({
    item_id: Number(row.querySelector(".ll-item").value),
    qty: Number(row.querySelector(".ll-qty").value) || 0,
  })).filter(l => l.qty > 0);
  if (!items.length) { toast("Line quantities must be greater than 0", true); return; }

  const payload = {
    mill_id: Number(document.getElementById("l-mill").value),
    loan_date: document.getElementById("l-date").value,
    note: document.getElementById("l-note").value.trim(),
    items,
  };
  try {
    const loan = await api.post("/loans", payload);
    toast("Loan recorded — stock updated");
    location.hash = "#/loans";
  } catch (e) { apiErr(e); }
}

// ---------------------------------------------------------------------------
// Loans & Returns
// ---------------------------------------------------------------------------

let loanStatusFilter = "";

registerRoute("loans", async () => {
  await renderLoansList();
});

async function renderLoansList(status) {
  if (status !== undefined) loanStatusFilter = status;
  const loans = await api.get("/loans");
  const filtered = loanStatusFilter ? loans.filter(l => l.status === loanStatusFilter) : loans;

  const statusBadge = (s) => {
    if (s === "Closed") return badge("Closed", "teal");
    if (s === "Partially Resolved") return badge("Partially Resolved", "amber");
    return badge("Outstanding", "rust");
  };

  const cards = filtered.length ? filtered.map(loan => `
    <div class="card">
      <div class="card-title">
        <span>${escapeHtml(loan.mill_name)} <span class="faint" style="font-weight:400;font-size:12px;">· ${fmtDate(loan.loan_date)}</span></span>
        ${statusBadge(loan.status)}
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Item</th><th class="num">Lent</th><th class="num">Returned</th><th class="num">Replaced</th><th class="num">Paid Off</th><th class="num">Outstanding</th><th class="no-print"></th></tr></thead>
          <tbody>
            ${loan.items.map(it => `
              <tr>
                <td>${escapeHtml(it.item_name)}${it.brand ? ` <span class="faint">— ${escapeHtml(it.brand)}</span>` : ""}</td>
                <td class="num">${fmtNum(it.qty)} ${escapeHtml(it.unit)}</td>
                <td class="num">${fmtNum(it.returned_qty)}</td>
                <td class="num">${fmtNum(it.replaced_qty)}</td>
                <td class="num">${fmtNum(it.paid_qty)}${it.paid_amount ? ` <span class="faint">(Rs.${fmtNum(it.paid_amount)})</span>` : ""}</td>
                <td class="num" style="color:${it.outstanding_qty > 0 ? 'var(--rust)' : 'var(--teal)'}; font-weight:600;">${fmtNum(it.outstanding_qty)}</td>
                <td class="no-print">${it.outstanding_qty > 0 ? `<button class="btn btn-primary btn-sm" onclick="resolveLoanModal(${it.id}, ${loan.id}, '${escapeHtml(it.item_name).replace(/'/g, "\\'")}', ${it.outstanding_qty}, '${escapeHtml(it.unit)}')">Resolve</button>` : `<span class="faint">✓</span>`}</td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
      ${loan.note ? `<div class="faint" style="margin-top:10px;font-size:12px;">Note: ${escapeHtml(loan.note)}</div>` : ""}
      <div class="no-print" style="margin-top:10px;text-align:right;">
        <button class="btn btn-ghost btn-sm" onclick="window.print()">🖨 Print Slip</button>
        <button class="btn btn-ghost btn-sm" onclick="deleteLoanConfirm(${loan.id})">Delete Loan</button>
      </div>
    </div>
  `).join("") : `<div class="card">${emptyState("↺", "No loans found", "Nothing lent out matching this filter.")}</div>`;

  setView(`
    ${pageHeader("Daily Entry", "Loans & Returns", `<a href="#/loan/new" class="btn btn-primary">＋ Lend Items</a>`)}
    <div class="tabs no-print">
      <div class="tab ${loanStatusFilter === "" ? "active" : ""}" onclick="renderLoansList('')">All</div>
      <div class="tab ${loanStatusFilter === "Outstanding" ? "active" : ""}" onclick="renderLoansList('Outstanding')">Outstanding</div>
      <div class="tab ${loanStatusFilter === "Partially Resolved" ? "active" : ""}" onclick="renderLoansList('Partially Resolved')">Partially Resolved</div>
      <div class="tab ${loanStatusFilter === "Closed" ? "active" : ""}" onclick="renderLoansList('Closed')">Closed</div>
    </div>
    ${cards}
  `);
}

function deleteLoanConfirm(id) {
  confirmDelete("Delete this loan and all its resolution history?", async () => {
    await api.del(`/loans/${id}`);
    toast("Loan deleted");
    renderLoansList();
  });
}

function resolveLoanModal(loanItemId, loanId, itemName, outstandingQty, unit) {
  const items = cache.items || [];
  openModal(`Resolve: ${escapeHtml(itemName)}`, `
    <div class="field-hint" style="margin-bottom:14px;">Outstanding: <strong class="mono">${fmtNum(outstandingQty)} ${escapeHtml(unit)}</strong></div>
    <div class="form-grid cols-1">
      <div class="field">
        <label>Resolution Type</label>
        <select id="r-type" onchange="toggleResolveFields()">
          <option value="returned">Returned (same item back)</option>
          <option value="paid">Paid — they paid instead of returning</option>
          <option value="replaced">Replaced — different item given instead</option>
        </select>
      </div>
      <div class="field">
        <label>Quantity Being Resolved</label>
        <input id="r-qty" type="number" min="0" step="any" max="${outstandingQty}" value="${outstandingQty}">
      </div>
      <div id="r-paid-field" class="field" style="display:none;">
        <label>Amount Received (Rs.)</label>
        <input id="r-amount" type="number" min="0" step="any" value="0">
      </div>
      <div id="r-replace-fields" style="display:none;">
        <div class="form-grid">
          <div class="field">
            <label>Replacement Item</label>
            <select id="r-replace-item">${optionList(items, "id", it => `${it.name}${it.brand ? " — " + it.brand : ""}`)}</select>
          </div>
          <div class="field">
            <label>Replacement Qty</label>
            <input id="r-replace-qty" type="number" min="0" step="any" value="0">
          </div>
        </div>
      </div>
      <div class="field">
        <label>Date</label>
        <input id="r-date" type="date" value="${todayStr()}">
      </div>
      <div class="field">
        <label>Note (optional)</label>
        <input id="r-note" type="text">
      </div>
    </div>
    <div class="form-actions">
      <button class="btn btn-ghost" onclick="closeModal()">Cancel</button>
      <button class="btn btn-primary" id="r-save">Save Resolution</button>
    </div>
  `);
  document.getElementById("r-save").addEventListener("click", async () => {
    const type = document.getElementById("r-type").value;
    const qty = Number(document.getElementById("r-qty").value) || 0;
    if (qty <= 0) { toast("Quantity must be greater than 0", true); return; }
    const payload = {
      loan_item_id: loanItemId,
      resolution_type: type,
      qty,
      resolution_date: document.getElementById("r-date").value,
      note: document.getElementById("r-note").value.trim(),
    };
    if (type === "paid") payload.amount = Number(document.getElementById("r-amount").value) || 0;
    if (type === "replaced") {
      payload.replacement_item_id = Number(document.getElementById("r-replace-item").value);
      payload.replacement_qty = Number(document.getElementById("r-replace-qty").value) || 0;
      if (payload.replacement_qty <= 0) { toast("Replacement quantity must be greater than 0", true); return; }
    }
    try {
      await api.post("/loan-resolutions", payload);
      closeModal();
      toast("Loan resolution recorded");
      renderLoansList();
    } catch (e) { apiErr(e); }
  });
}

function toggleResolveFields() {
  const type = document.getElementById("r-type").value;
  document.getElementById("r-paid-field").style.display = type === "paid" ? "block" : "none";
  document.getElementById("r-replace-fields").style.display = type === "replaced" ? "block" : "none";
}

// ---------------------------------------------------------------------------
// Report: By Group
// ---------------------------------------------------------------------------

registerRoute("reports/groups", async () => {
  await renderGroupReport();
});

async function renderGroupReport(dateFrom, dateTo) {
  let q = "";
  if (dateFrom || dateTo) {
    const p = new URLSearchParams();
    if (dateFrom) p.set("date_from", dateFrom);
    if (dateTo) p.set("date_to", dateTo);
    q = "?" + p.toString();
  }
  const data = await api.get("/reports/groups" + q);
  const rows = data.length ? data.map(g => `
    <tr class="row-link" onclick="location.hash='#/reports/items?group_id=${g.group_id}'">
      <td>${escapeHtml(g.group_name)}</td>
      <td class="num">${g.item_count}</td>
      <td class="num">${fmtNum(g.purchased)}</td>
      <td class="num">${fmtNum(g.used)}</td>
      <td class="num">${fmtNum(g.outstanding_loan)}</td>
      <td class="num" style="font-weight:600;">${fmtNum(g.remaining)}</td>
      <td class="num">${fmtMoney(g.spend)}</td>
      <td class="num">${g.low_stock_count > 0 ? badge(g.low_stock_count + " low", "rust") : badge("OK", "teal")}</td>
    </tr>
  `).join("") : `<tr><td colspan="8">${emptyState("▤", "No data yet", "")}</td></tr>`;

  setView(`
    ${pageHeader("Reports", "Stock Report — By Group", `<button class="btn" onclick="window.print()">🖨 Print</button>`)}
    <div class="filter-bar">
      <label class="faint" style="font-size:12px;">From</label>
      <input type="date" id="gr-from" value="${dateFrom || ""}">
      <label class="faint" style="font-size:12px;">To</label>
      <input type="date" id="gr-to" value="${dateTo || ""}">
      <button class="btn btn-sm" onclick="renderGroupReport(document.getElementById('gr-from').value, document.getElementById('gr-to').value)">Apply</button>
      <button class="btn btn-ghost btn-sm" onclick="renderGroupReport()">Clear</button>
    </div>
    <div class="card">
      <div class="table-wrap">
        <table>
          <thead><tr><th>Group</th><th class="num">Items</th><th class="num">Purchased</th><th class="num">Used</th><th class="num">On Loan</th><th class="num">Remaining</th><th class="num">Spend</th><th class="num">Status</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>
  `);
}

// ---------------------------------------------------------------------------
// Report: By Item
// ---------------------------------------------------------------------------

registerRoute("reports/items", async (params, query) => {
  await renderItemReport();
});

async function renderItemReport(dateFrom, dateTo, groupId) {
  const hashQuery = location.hash.split("?")[1];
  if (groupId === undefined && hashQuery) {
    const p = new URLSearchParams(hashQuery);
    groupId = p.get("group_id") || "";
  }
  const md = await loadMasterData();
  const p = new URLSearchParams();
  if (dateFrom) p.set("date_from", dateFrom);
  if (dateTo) p.set("date_to", dateTo);
  if (groupId) p.set("group_id", groupId);
  const data = await api.get("/reports/items?" + p.toString());

  const rows = data.length ? data.map(it => `
    <tr class="row-link" onclick="location.hash='#/item/${it.item_id}'">
      <td>${escapeHtml(it.item_name)}${it.brand ? ` <span class="faint">— ${escapeHtml(it.brand)}</span>` : ""}</td>
      <td><span class="badge badge-muted">${escapeHtml(it.group_name)}</span></td>
      <td class="num">${fmtNum(it.purchased)}</td>
      <td class="num">${fmtNum(it.used)}</td>
      <td class="num">${fmtNum(it.outstanding_loan)}</td>
      <td>${gauge(it.remaining, it.reorder_level)}</td>
      <td class="num">${fmtMoney(it.spend)}</td>
    </tr>
  `).join("") : `<tr><td colspan="7">${emptyState("▥", "No items match", "")}</td></tr>`;

  setView(`
    ${pageHeader("Reports", "Stock Report — By Item", `<button class="btn" onclick="window.print()">🖨 Print</button>`)}
    <div class="filter-bar">
      <select id="ir-group" onchange="renderItemReport(document.getElementById('ir-from').value, document.getElementById('ir-to').value, this.value)">
        <option value="">All Groups</option>
        ${optionList(md.groups, "id", g => g.name, groupId)}
      </select>
      <label class="faint" style="font-size:12px;">From</label>
      <input type="date" id="ir-from" value="${dateFrom || ""}">
      <label class="faint" style="font-size:12px;">To</label>
      <input type="date" id="ir-to" value="${dateTo || ""}">
      <button class="btn btn-sm" onclick="renderItemReport(document.getElementById('ir-from').value, document.getElementById('ir-to').value, document.getElementById('ir-group').value)">Apply</button>
      <button class="btn btn-ghost btn-sm" onclick="renderItemReport('','','')">Clear</button>
    </div>
    <div class="card">
      <div class="table-wrap">
        <table>
          <thead><tr><th>Item</th><th>Group</th><th class="num">Purchased</th><th class="num">Used</th><th class="num">On Loan</th><th>Stock Level</th><th class="num">Spend</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>
  `);
}

// ---------------------------------------------------------------------------
// Item Detail / History
// ---------------------------------------------------------------------------

registerRoute("item/:id", async (params) => {
  const data = await api.get(`/reports/item/${params.id}/history`);
  const s = data.stock;
  const events = data.events.slice().reverse();

  const timelineHtml = events.length ? events.map(e => `
    <div class="timeline-item">
      <div class="timeline-date">${fmtDate(e.date)}</div>
      <div class="timeline-type">${e.type}
        ${e.qty !== 0 ? `<span class="timeline-qty ${e.qty > 0 ? "pos" : "neg"}">${e.qty > 0 ? "+" : ""}${fmtNum(e.qty)}</span>` : ""}
      </div>
      <div class="timeline-detail">${escapeHtml(e.detail)}</div>
    </div>
  `).join("") : emptyState("○", "No movement yet", "");

  setView(`
    ${pageHeader("Item History", `${escapeHtml(data.item.name)}${data.item.brand ? " — " + escapeHtml(data.item.brand) : ""}`, `<button class="btn" onclick="window.print()">🖨 Print</button>`)}

    <div class="stat-grid">
      <div class="stat-tile"><div class="stat-label">Group</div><div class="stat-value" style="font-size:16px;font-family:var(--font-body);">${escapeHtml(data.item.group_name)}</div></div>
      <div class="stat-tile"><div class="stat-label">Purchased</div><div class="stat-value">${fmtNum(s.purchased)}</div><div class="stat-sub">${escapeHtml(data.item.unit)}</div></div>
      <div class="stat-tile"><div class="stat-label">Used</div><div class="stat-value">${fmtNum(s.used)}</div></div>
      <div class="stat-tile"><div class="stat-label">On Loan</div><div class="stat-value ${s.outstanding_loan > 0 ? 'amber' : ''}">${fmtNum(s.outstanding_loan)}</div></div>
      <div class="stat-tile"><div class="stat-label">Remaining</div><div class="stat-value ${s.low_stock ? 'rust' : 'teal'}">${fmtNum(s.remaining)}</div><div class="stat-sub">reorder at ${fmtNum(s.reorder_level)}</div></div>
      <div class="stat-tile"><div class="stat-label">Total Spend</div><div class="stat-value" style="font-size:20px;">${fmtMoney(s.spend)}</div></div>
    </div>

    <div class="card">
      <div class="card-title">Movement History</div>
      <div class="timeline">${timelineHtml}</div>
    </div>
  `);
});

// ---------------------------------------------------------------------------
// Report: By Machine
// ---------------------------------------------------------------------------

registerRoute("reports/machines", async () => {
  await renderMachineReport();
});

async function renderMachineReport(dateFrom, dateTo) {
  const p = new URLSearchParams();
  if (dateFrom) p.set("date_from", dateFrom);
  if (dateTo) p.set("date_to", dateTo);
  const data = await api.get("/reports/machines?" + p.toString());

  const cards = data.length ? data.map(m => `
    <div class="card">
      <div class="card-title">${escapeHtml(m.machine_name)}</div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Item</th><th>Group</th><th class="num">Total Used</th></tr></thead>
          <tbody>
            ${m.items.map(it => `
              <tr class="row-link" onclick="location.hash='#/item/${it.item_id}'">
                <td>${escapeHtml(it.item_name)}</td>
                <td><span class="badge badge-muted">${escapeHtml(it.group_name)}</span></td>
                <td class="num">${fmtNum(it.total_qty)} ${escapeHtml(it.unit)}</td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    </div>
  `).join("") : `<div class="card">${emptyState("▦", "No usage recorded yet", "Record usage entries to see consumption per machine.")}</div>`;

  setView(`
    ${pageHeader("Reports", "Consumption — By Machine", `<button class="btn" onclick="window.print()">🖨 Print</button>`)}
    <div class="filter-bar">
      <label class="faint" style="font-size:12px;">From</label>
      <input type="date" id="mr-from" value="${dateFrom || ""}">
      <label class="faint" style="font-size:12px;">To</label>
      <input type="date" id="mr-to" value="${dateTo || ""}">
      <button class="btn btn-sm" onclick="renderMachineReport(document.getElementById('mr-from').value, document.getElementById('mr-to').value)">Apply</button>
      <button class="btn btn-ghost btn-sm" onclick="renderMachineReport()">Clear</button>
    </div>
    ${cards}
  `);
}

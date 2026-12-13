// Admin dashboard: stats, add/edit items, bookings, QR, commission AI
const u = user();
if (!u || u.role !== "admin") location.href = "/login.html?next=admin.html";
const F = ["title", "category", "description", "actualPrice", "rentPrice", "durationUnit", "minUnits", "maxUnits", "deposit", "condition", "city", "area", "images", "ownerName", "ownerPhone", "commissionPct", "status"];
let items = [];

// ---- tabs ----
$$(".tabs button").forEach((b) => (b.onclick = () => {
  $$(".tabs button").forEach((x) => x.classList.toggle("on", x === b));
  ["over", "items", "book", "leads"].forEach((s) => $("#" + s).classList.toggle("hide", s !== b.dataset.t));
  if (b.dataset.t === "book") loadBookings();
  if (b.dataset.t === "leads") loadLeads();
}));

// ---- overview ----
async function loadOver() {
  const [s, q, m] = await Promise.all([api("/api/admin/stats"), api("/api/admin/qr"), api("/api/admin/ml")]);
  $("#stats").innerHTML = [["Bookings", s.bookings], ["Active rentals", s.active], ["Revenue", money(s.revenue)], ["Commission earned", money(s.commission)], ["Commission pending (COD)", money(s.commissionPending)], ["Owners' payout", money(s.ownerPayout)], ["COD to confirm", s.reserved], ["New lender requests", s.newLeads], ["Items", s.items], ["Users", s.users], ["Refunds due", s.refundsDue]]
    .map(([k, v]) => `<div class="stat"><b>${v}</b>${k}</div>`).join("");
  $("#qr").src = q.image; $("#qrurl").textContent = q.url;
  mlInfo(m);
}
const mlInfo = (m) => ($("#mlinfo").innerHTML = `Ridge regression · trained on ${m.samples} examples (${m.realExamples} real decisions)<br>Avg error ±${m.mae}% · fit R² ${m.r2}<br>Last trained ${new Date(m.trainedAt).toLocaleString("en-IN")}`);
$("#retrain").onclick = async () => { try { mlInfo(await api("/api/admin/ml/retrain", { method: "POST" })); toast("Model retrained"); } catch (e) { toast(e.message); } };

// ---- items ----
const fmsg = (t, ok) => { const m = $("#fmsg"); m.textContent = t; m.className = "msg " + (ok ? "success" : "error"); };
const body = () => Object.fromEntries(F.map((k) => [k, $("#" + k).value]));

async function loadItems() {
  items = await api("/api/products/admin/list");
  $("#ilist").innerHTML = items.map((p) => `<tr><td><b>${esc(p.title)}</b><br><span class="muted">${esc(p.category)} · ${esc(p.city || "")}</span>${p.status === "hidden" ? ' <span class="tag w">hidden</span>' : ""}</td>
    <td>${money(p.rentPrice)}/${esc(p.durationUnit)}</td><td>${money(p.actualPrice)}</td><td>${p.commissionPct}% ${p.commissionManual ? '<span class="tag">manual</span>' : '<span class="tag b">AI</span>'}<br><span class="muted">We earn ${money(Math.round(p.rentPrice * p.commissionPct / 100))} per ${esc(p.durationUnit)}</span></td>
    <td>${esc(p.ownerName || "-")}<br><span class="muted">${esc(p.ownerPhone || "")}</span></td><td>${p.timesRented}×</td>
    <td><button class="btn sm g" data-edit="${p.id}">Edit</button> <button class="btn sm red" data-del="${p.id}">Remove</button></td></tr>`).join("") || '<tr><td colspan="7" class="empty">No items yet. Add your first item above.</td></tr>';
}
function reset() { $("#f").reset(); $("#eid").value = ""; $("#ftitle").textContent = "Add item"; $("#cancel").classList.add("hide"); }
$("#cancel").onclick = reset;

$("#f").addEventListener("submit", async (e) => {
  e.preventDefault(); const id = $("#eid").value;
  try {
    await api(id ? "/api/products/" + id : "/api/products", { method: id ? "PUT" : "POST", body: body() });
    fmsg("Saved ✔", true); reset(); loadItems();
  } catch (err) { fmsg(err.message); }
});
$("#suggest").onclick = async () => {
  try { $("#commissionPct").value = (await api("/api/products/admin/suggest-commission", { method: "POST", body: body() })).commissionPct; }
  catch (e) { fmsg(e.message); }
};
document.addEventListener("click", async (e) => {
  const ed = e.target.closest("[data-edit]"), del = e.target.closest("[data-del]");
  if (ed) {
    const p = items.find((x) => x.id == ed.dataset.edit);
    F.forEach((k) => ($("#" + k).value = k === "images" ? (p.images || []).join("\n") : p[k] ?? ""));
    $("#eid").value = p.id; earn(); $("#ftitle").textContent = "Edit item #" + p.id; $("#cancel").classList.remove("hide"); scrollTo({ top: 0, behavior: "smooth" });
  }
  if (del && confirm("Remove this item from the website?")) { try { await api("/api/products/" + del.dataset.del, { method: "DELETE" }); loadItems(); } catch (er) { toast(er.message); } }
  const pay = e.target.closest("[data-pay]");
  if (pay) { try { await api("/api/bookings/admin/" + pay.dataset.pay, { method: "PUT", body: { paymentStatus: "paid" } }); loadBookings(); loadOver(); } catch (er) { toast(er.message); } }
  const act = e.target.closest("[data-act]");
  if (act) {
    const [id, status] = act.dataset.act.split(":"); let note = "", refund = false;
    if (status === "closed") { note = prompt("Any damage? (leave empty if none)") ?? null; if (note === null) return; refund = confirm(note ? "Refund the deposit anyway?" : "No damage. Refund the deposit now?"); }
    try { await api("/api/bookings/admin/" + id, { method: "PUT", body: { status, damageNote: note, depositRefunded: refund } }); loadBookings(); } catch (er) { toast(er.message); }
  }
});

// ---- bookings ----
async function loadBookings() {
  const rows = await api("/api/bookings/admin/all");
  $("#blist").innerHTML = rows.map((r) => `<tr><td>RL-${r.id}</td><td>${esc(r.Product && r.Product.title)}<br><span class="muted">Owner: ${esc(r.Product && r.Product.ownerName || "-")} ${esc(r.Product && r.Product.ownerPhone || "")}</span></td>
    <td>${esc(r.User && r.User.name)}<br><span class="muted">${esc(r.User && r.User.phone || "")}<br>${esc(r.User && r.User.email || "")}</span></td>
    <td>${fmtDate(r.startDate)}<br>→ ${fmtDate(r.endDate)}</td>
    <td>${money(r.total)} · ${r.paymentMethod === "cod" ? "COD" : "Online"} · <b>${esc(r.paymentStatus)}</b><br><span class="muted">Our ${money(r.commissionAmount)} (${r.commissionPct}%)<br>Owner gets ${money(r.ownerPayout)}</span></td>
    <td><span class="tag ${r.status === "refund_due" ? "r" : r.status === "active" ? "b" : ""}">${esc(r.status)}</span>${r.damageNote ? `<br><span class="muted">${esc(r.damageNote)}</span>` : ""}</td>
    <td>${r.status === "reserved" ? `<button class="btn sm" data-act="${r.id}:active">Confirm (after call)</button> <button class="btn sm red" data-act="${r.id}:cancelled">Cancel</button>` : r.status === "active" ? `${r.paymentStatus === "unpaid" ? `<button class="btn sm o" data-pay="${r.id}">Cash collected</button> ` : ""}<button class="btn sm" data-act="${r.id}:returned">Mark returned</button>` : r.status === "returned" ? `<button class="btn sm o" data-act="${r.id}:closed">Close + deposit</button>` : r.status === "refund_due" ? `<button class="btn sm red" data-act="${r.id}:cancelled">Refund done</button>` : ""}</td></tr>`).join("") || '<tr><td colspan="7" class="empty">No bookings yet.</td></tr>';
}

(async () => {
  try {
    $("#category").innerHTML = (await api("/api/products/meta")).categories.map((c) => `<option>${esc(c)}</option>`).join("");
    await Promise.all([loadOver(), loadItems()]);
  } catch (e) { toast(e.message); }
})();

// ---- owner requests (people who want to rent out their item) ----
async function loadLeads() {
  const rows = await api("/api/leads/admin");
  $("#llist").innerHTML = rows.map((l) => `<tr><td>${new Date(l.createdAt).toLocaleDateString("en-IN")}</td>
    <td>${esc(l.name)}<br><a href="tel:${esc(l.phone)}">${esc(l.phone)}</a></td><td>${esc(l.itemName)}<br><span class="muted">${esc(l.city || "")} ${esc(l.note || "")}</span></td><td>${esc(l.expectedRent || "-")}</td>
    <td><select data-lead="${l.id}" style="width:auto">${["new", "contacted", "listed", "rejected"].map((s) => `<option ${s === l.status ? "selected" : ""}>${s}</option>`).join("")}</select></td></tr>`).join("") || '<tr><td colspan="5" class="empty">No requests yet.</td></tr>';
}
document.addEventListener("change", async (e) => {
  const s = e.target.closest("[data-lead]"); if (!s) return;
  try { await api("/api/leads/admin/" + s.dataset.lead, { method: "PUT", body: { status: s.value } }); toast("Updated"); } catch (er) { toast(er.message); }
});

// Live preview: how much we earn on this item
const earn = () => {
  const r = +$("#rentPrice").value || 0, c = +$("#commissionPct").value || 0, ours = Math.round((r * c) / 100);
  $("#earn").innerHTML = r ? `Customer pays ${money(r)} per ${$("#durationUnit").value} → <b>we earn ${money(ours)}</b> (${c}%), owner gets ${money(r - ours)}` : "";
};
["rentPrice", "commissionPct", "durationUnit"].forEach((id) => $("#" + id).addEventListener("input", earn));
$("#suggest").addEventListener("click", () => setTimeout(earn, 700));

// My rentals: bookings, status, and rating
if (!localStorage.getItem("token")) location.href = "/login.html?next=rentals.html";
const qp = new URLSearchParams(location.search);
if (qp.get("paid")) $("#ok").style.display = "block";
if (qp.get("cod")) { $("#ok").textContent = "✅ Booking requested! We will call you shortly to confirm. Pay cash when you receive the item."; $("#ok").style.display = "block"; }
const LABEL = { reserved: ["Requested - we will call you", "w"], active: ["Active", "b"], returned: ["Returned - being checked", "w"], closed: ["Completed", ""], refund_due: ["Refund in progress", "r"] };

async function load() {
  try {
    const rows = await api("/api/bookings/mine");
    $("#list").innerHTML = rows.length ? rows.map((r) => {
      const [txt, cls] = LABEL[r.status] || [r.status, ""], p = r.Product || {};
      return `<div class="box"><div class="row" style="align-items:center"><img src="${esc(img(p))}" alt="" style="max-width:90px;border-radius:10px;height:70px;object-fit:cover;flex:none">
        <div><b>${esc(p.title)}</b> <span class="tag ${cls}">${txt}</span><div class="muted">Booking RL-${r.id} · ${r.units} ${esc(unitName(r.unitType, r.units))}</div>
        <div class="muted">${fmtDate(r.startDate)} → return by <b>${fmtDate(r.endDate)}</b> · ${r.paymentStatus === "paid" ? "Paid" : "Pay cash on handover:"} ${money(r.total)} (deposit ${money(r.deposit)}${r.depositRefunded ? ", refunded" : ""})</div></div></div>
        ${!r.Review && !["refund_due", "reserved"].includes(r.status) ? `<div style="margin-top:10px"><select data-rate="${r.id}" data-p="${p.id}" style="width:auto"><option value="">Rate this item</option>${[5, 4, 3, 2, 1].map((n) => `<option value="${n}">${"★".repeat(n)}</option>`).join("")}</select>
          <input data-c="${r.id}" placeholder="Write a short review (optional)" style="margin-top:6px"></div>` : r.Review ? `<div class="stars">${stars(r.Review.rating)} <span class="muted">your rating</span></div>` : ""}</div>`;
    }).join("") : '<div class="empty">No rentals yet. <a href="/">Browse items</a></div>';
  } catch (e) { $("#list").innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
}
document.addEventListener("change", async (e) => {
  const s = e.target.closest("[data-rate]"); if (!s || !s.value) return;
  try {
    await api(`/api/products/${s.dataset.p}/reviews`, { method: "POST", body: { rentalId: s.dataset.rate, rating: s.value, comment: $(`[data-c="${s.dataset.rate}"]`).value } });
    toast("Thanks for your review!"); load();
  } catch (err) { toast(err.message); }
});
load();

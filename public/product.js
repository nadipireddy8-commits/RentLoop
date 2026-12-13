// Item page: details, "Rent this item" contact button, online booking + payment, reviews
const id = new URLSearchParams(location.search).get("id");
const method = () => (document.querySelector("[name=pm]:checked") || {}).value || "online";
let P, cfg = { contactPhone: "", paymentsReady: false }, quote = null;

(async () => {
  try {
    [P, cfg] = await Promise.all([api("/api/products/" + encodeURIComponent(id)), api("/api/config")]);
    document.title = P.title + " | RentLoop";
    render();
  } catch (e) { $("#main").innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
})();

function render() {
  const u = user(), imgs = P.images && P.images.length ? P.images : ["/placeholder.svg"];
  const today = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
  const ph = cfg.contactPhone || "", dg = ph.replace(/\D/g, ""),
    wa = `https://wa.me/${dg.length === 10 ? "91" + dg : dg}?text=${encodeURIComponent(`Hi, I want to rent "${P.title}" (Item #${P.id}) from RentLoop.`)}`;
  $("#main").innerHTML = `<div class="cols"><div>
    <div class="gallery"><img id="big" src="${esc(imgs[0])}" alt="">
      <div class="thumbs">${imgs.map((s) => `<img src="${esc(s)}" alt="">`).join("")}</div></div>
    <div class="box" style="margin-top:16px"><h3 style="margin-top:0">About this item</h3>
      <p>${esc(P.description || "No description yet.")}</p>
      <span class="tag">${esc(P.category)}</span><span class="tag b">Condition: ${esc(P.condition)}</span>
      <p class="muted">📍 ${esc([P.area, P.city].filter(Boolean).join(", ") || "Location on request")}</p></div>
    <div class="box"><h3 style="margin-top:0">Reviews</h3><div id="reviews"></div></div></div>
  <div><div class="box"><h1 style="margin:0 0 6px;font-size:24px">${esc(P.title)}</h1>
    <div class="muted">${P.ratingCount ? `<span class="stars">${stars(P.ratingAvg)}</span> ${P.ratingAvg} (${P.ratingCount} reviews)` : "No ratings yet"}</div>
    <div style="margin:10px 0"><span class="price" style="font-size:26px">${money(P.rentPrice)}<small> / ${esc(P.durationUnit)}</small></span><span class="strike">New price ${money(P.actualPrice)}</span></div>
    <p class="muted" style="margin:4px 0">📍 ${esc([P.area, P.city].filter(Boolean).join(", ") || "Location on request")}<br>
      ⏱ Rent for ${P.minUnits} to ${P.maxUnits} ${esc(P.durationUnit)}s · Refundable deposit ${money(P.deposit)}<br>
      ✅ ${P.busy.length ? "Available (some dates are booked)" : "Available now"}</p>
    ${P.busy.length ? `<p class="muted">Booked: ${P.busy.map((b) => fmtDate(b.startDate) + " – " + fmtDate(b.endDate)).join(", ")}</p>` : ""}
    ${ph ? `<div class="row" style="margin-top:12px"><a class="btn g" href="tel:${esc(ph)}">📞 Call ${esc(ph)}</a><a class="btn g" target="_blank" rel="noopener" href="${esc(wa)}">💬 WhatsApp</a></div>` : ""}</div>
  <div class="box"><h3 style="margin-top:0">Book this item</h3>
    <div class="row"><div><label>Start date</label><input type="date" id="start" min="${today}" value="${today}"></div>
    <div><label>How many ${esc(P.durationUnit)}s</label><input type="number" id="units" min="${P.minUnits}" max="${P.maxUnits}" value="${P.minUnits}"></div></div>
    <div id="qbox" class="muted" style="margin:12px 0"></div>
    <label>Payment method</label>
    <div class="row"><label class="box" style="margin:0;padding:10px;cursor:pointer;font-weight:500"><input type="radio" name="pm" value="online" style="width:auto"> Pay online<br><span class="muted">UPI, PhonePe, GPay, Paytm, cards</span></label>
    <label class="box" style="margin:0;padding:10px;cursor:pointer;font-weight:500"><input type="radio" name="pm" value="cod" style="width:auto"> Cash on delivery<br><span class="muted">Pay at handover. We call to confirm.</span></label></div>
    <label>Your mobile (for WhatsApp/SMS updates)</label><input id="phone" inputmode="numeric" maxlength="14" placeholder="10-digit mobile" value="${esc(u && u.phone || "")}">
    <br><button class="btn full" id="payBtn"></button>
    <div id="msg" class="msg"></div>
    <p class="muted">The deposit is refunded after the item is returned in good condition.</p></div></div></div>`;

  $$(".thumbs img").forEach((t) => (t.onclick = () => ($("#big").src = t.src)));
  renderReviews();
  $("#start").onchange = $("#units").oninput = getQuote;
  $("#payBtn").onclick = pay;
  // online is the default; if payments are not set up yet, only cash on delivery is offered
  const online = document.querySelector("[name=pm][value=online]"), cod = document.querySelector("[name=pm][value=cod]");
  online.disabled = !cfg.paymentsReady; (cfg.paymentsReady ? online : cod).checked = true;
  $$("[name=pm]").forEach((r) => (r.onchange = setBtn)); setBtn();
  getQuote();
}

function renderReviews() {
  $("#reviews").innerHTML = P.reviews.length ? P.reviews.map((r) => `<div style="margin-bottom:10px"><span class="stars">${stars(r.rating)}</span> <b>${esc(r.name)}</b>
    <div>${esc(r.comment)}</div></div>`).join("") : '<div class="muted">No reviews yet.</div>';
}

async function getQuote() {
  const box = $("#qbox"); quote = null;
  try {
    quote = await api("/api/bookings/quote", { method: "POST", body: { productId: P.id, units: $("#units").value, startDate: $("#start").value } });
    box.innerHTML = `<b>${fmtDate(quote.startDate)} → ${fmtDate(quote.endDate)}</b><br>Rent ${money(quote.rentAmount)} + deposit ${money(quote.deposit)}<br>
      <b style="font-size:18px;color:var(--pd)">Total ${money(quote.total)}</b> ${quote.available ? "" : '<span class="tag r">Dates not available</span>'}`;
  } catch (e) { box.textContent = e.message; }
}

function say(t, type = "error") { const m = $("#msg"); m.textContent = t; m.className = "msg " + type; }

async function pay() {
  if (!user()) return (location.href = "/login.html?next=" + encodeURIComponent("product.html?id=" + id));
  if (!quote || !quote.available) return say("Please pick dates that are available");
  const btn = $("#payBtn"); btn.disabled = true; btn.textContent = "Please wait...";
  try {
    const o = await api("/api/bookings", { method: "POST", body: { productId: P.id, units: $("#units").value, startDate: $("#start").value, phone: $("#phone").value, method: method() } });
    if (o.cod) return (location.href = "/rentals.html?cod=1");
    const u = user();
    const rz = new Razorpay({
      key: o.keyId, amount: o.amount, currency: "INR", order_id: o.orderId, name: "RentLoop", description: P.title,
      prefill: { name: u.name, email: u.email, contact: $("#phone").value }, theme: { color: "#0d9488" },
      handler: async (r) => {
        try { await api("/api/bookings/verify", { method: "POST", body: r }); location.href = "/rentals.html?paid=1"; }
        catch (e) { say("Payment received but confirmation is delayed. Check My rentals in a minute or contact us."); }
      },
      modal: { ondismiss: () => { btn.disabled = false; setBtn(); say(`Payment cancelled. Your dates are held for ${o.holdMinutes} minutes.`); } }
    });
    rz.on("payment.failed", () => say("Payment failed. You can try again."));
    rz.open();
  } catch (e) { say(e.message); btn.disabled = false; setBtn(); getQuote(); }
}

// Button text follows the chosen payment method
function setBtn() { $("#payBtn").textContent = method() === "cod" ? "Request booking (Cash on delivery)" : "Pay with UPI / Card"; }

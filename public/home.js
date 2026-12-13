// Home page: search, filters, item cards
let page = 1, timer;
async function load(reset = true) {
  if (reset) { page = 1; $("#grid").innerHTML = ""; }
  const qs = new URLSearchParams({ q: $("#q").value.trim(), category: $("#cat").value, city: $("#city").value, sort: $("#sort").value, page });
  try {
    const d = await api("/api/products?" + qs);
    $("#grid").insertAdjacentHTML("beforeend", d.items.map((p) => `
      <a class="card" href="/product.html?id=${p.id}"><img src="${esc(img(p))}" alt="" loading="lazy">
      <div class="b"><h3>${esc(p.title)}</h3>
      <div class="muted">${p.ratingCount ? `<span class="stars">${stars(p.ratingAvg)}</span> ${p.ratingAvg} (${p.ratingCount})` : "No ratings yet"}</div>
      <div class="muted">📍 ${esc([p.area, p.city].filter(Boolean).join(", ") || "Location on request")}</div>
      <div><span class="price">${money(p.rentPrice)}<small> / ${esc(p.durationUnit)}</small></span><span class="strike">${money(p.actualPrice)}</span></div></div></a>`).join(""));
    const more = $("#more");
    if (!$("#grid").children.length) { more.textContent = "No items found. Try a different search."; more.classList.remove("hide"); }
    else if (page < d.pages) { more.innerHTML = '<button class="btn g" id="lm">Load more</button>'; more.classList.remove("hide"); $("#lm").onclick = () => { page++; load(false); }; }
    else more.classList.add("hide");
  } catch (e) { toast(e.message); }
}
(async () => {
  try {
    const m = await api("/api/products/meta");
    $("#cat").insertAdjacentHTML("beforeend", m.categories.map((c) => `<option>${esc(c)}</option>`).join(""));
    $("#city").insertAdjacentHTML("beforeend", m.cities.map((c) => `<option>${esc(c)}</option>`).join(""));
  } catch {}
  load();
  $("#q").oninput = () => { clearTimeout(timer); timer = setTimeout(load, 350); };
  ["cat", "city", "sort"].forEach((id) => ($("#" + id).onchange = () => load()));
})();

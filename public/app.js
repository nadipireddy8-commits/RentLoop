// Shared helpers used by every page
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
// Escape text before putting it in HTML (stops script injection)
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const money = (n) => "₹" + Number(n || 0).toLocaleString("en-IN");
const stars = (v) => "★".repeat(Math.round(v || 0)) + "☆".repeat(5 - Math.round(v || 0));
const img = (p) => (p.images && p.images[0]) || "/placeholder.svg";
const fmtDate = (d) => new Date(d + "T00:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const user = () => { try { return JSON.parse(localStorage.getItem("user")); } catch { return null; } };
const unitName = (u, n) => u + (n > 1 ? "s" : "");

// Broken image -> placeholder (no inline handlers, keeps the page secure)
document.addEventListener("error", (e) => { if (e.target.tagName === "IMG" && !e.target.dataset.f) { e.target.dataset.f = 1; e.target.src = "/placeholder.svg"; } }, true);

function toast(msg) {
  let t = $("#toast"); if (!t) { t = document.createElement("div"); t.id = "toast"; document.body.append(t); }
  t.textContent = msg; t.style.display = "block"; clearTimeout(t.h); t.h = setTimeout(() => (t.style.display = "none"), 3500);
}

// Talk to the server. Adds the login token and turns errors into messages.
async function api(path, { method = "GET", body } = {}) {
  const token = localStorage.getItem("token");
  let res;
  try {
    res = await fetch(path, { method, headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  } catch { throw new Error("Cannot reach the server. Check your internet."); }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && token) { localStorage.removeItem("token"); localStorage.removeItem("user"); }
  if (!res.ok) { const e = new Error(data.message || "Something went wrong"); e.status = res.status; throw e; }
  return data;
}

function saveSession(d) {
  localStorage.setItem("token", d.token); localStorage.setItem("user", JSON.stringify(d.user));
  const next = new URLSearchParams(location.search).get("next");
  location.href = next && /^[a-z0-9_-]+\.html(\?[\w=&-]*)?$/i.test(next) ? next : (d.user.role === "admin" ? "/admin.html" : "/");
}
function logout() { localStorage.clear(); location.href = "/"; }

// Top bar on every page (no Admin link: only you open /admin.html directly)
function nav() {
  const u = user();
  $("#nav").innerHTML = `<header><div class="wrap"><a class="brand" href="/">Rent<span>Loop</span></a><nav>
    <a href="/">Browse</a><a href="/lend.html">Rent my product</a>
    ${u ? `<a href="/rentals.html">My rentals</a><a href="#" id="lo">Logout</a>`
        : `<a href="/login.html">Login</a><a class="btn sm" href="/register.html">Sign up</a>`}</nav></div></header>`;
  const lo = $("#lo"); if (lo) lo.onclick = (e) => { e.preventDefault(); logout(); };
}
document.addEventListener("DOMContentLoaded", nav);
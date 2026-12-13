// "Rent out your item" page: contact buttons + callback request
(async () => {
  const { contactPhone } = await api("/api/config").catch(() => ({ contactPhone: "" }));
  const d = (contactPhone || "").replace(/\D/g, "");
  $("#ph").textContent = contactPhone || "";
  $("#call").href = "tel:" + contactPhone;
  $("#wa").href = `https://wa.me/${d.length === 10 ? "91" + d : d}?text=${encodeURIComponent("Hi, I want to rent out my item through RentLoop.")}`;
  if (!contactPhone) $("#call").classList.add("hide"), $("#wa").classList.add("hide");
})();
const u = user(); if (u) $("#name").value = u.name || "";
$("#f").addEventListener("submit", async (e) => {
  e.preventDefault(); const m = $("#msg"), b = $("#go");
  b.disabled = true; b.textContent = "Sending...";
  try {
    await api("/api/leads", { method: "POST", body: Object.fromEntries(["name", "phone", "itemName", "expectedRent", "city", "note"].map((k) => [k, $("#" + k).value])) });
    m.textContent = "✅ Thanks! We will call you soon."; m.className = "msg success"; e.target.reset();
  } catch (err) { m.textContent = err.message; m.className = "msg error"; }
  b.disabled = false; b.textContent = "Request callback";
});

// WhatsApp + SMS using Twilio. If keys are missing it just logs (the booking still works).
const SID = process.env.TWILIO_SID, TOKEN = process.env.TWILIO_TOKEN;

async function send(to, from, body) {
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${SID}/Messages.json`, {
    method: "POST",
    headers: { Authorization: "Basic " + Buffer.from(`${SID}:${TOKEN}`).toString("base64"), "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ To: to, From: from, Body: body })
  });
  if (!res.ok) throw new Error(`Twilio ${res.status}: ${(await res.text()).slice(0, 150)}`);
}
const fmt = (d) => new Date(d + "T00:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const duration = (r) => `${r.units} ${r.unitType}${r.units > 1 ? "s" : ""} (${fmt(r.startDate)} to ${fmt(r.endDate)})`;

// Send the same text on WhatsApp and SMS
async function deliver(user, text) {
  if (!user.phone) return;
  const to = "+91" + user.phone;
  if (!SID || !TOKEN) return console.log("[notify] Twilio not configured. Message would be:\n" + text);
  const jobs = [];
  if (process.env.TWILIO_WHATSAPP_FROM) jobs.push(send("whatsapp:" + to, process.env.TWILIO_WHATSAPP_FROM, text));
  if (process.env.TWILIO_SMS_FROM) jobs.push(send(to, process.env.TWILIO_SMS_FROM, text));
  (await Promise.allSettled(jobs)).forEach((r) => r.status === "rejected" && console.error("[notify]", r.reason.message));
}

// Booking confirmed: after online payment, or after we confirm a cash-on-delivery request
async function bookingConfirmed(r, p, user) {
  const pay = r.paymentMethod === "cod" && r.paymentStatus !== "paid"
    ? `Pay in cash at handover: ₹${r.total} (rent ₹${r.rentAmount} + refundable deposit ₹${r.deposit})`
    : `Paid: ₹${r.total} (rent ₹${r.rentAmount} + refundable deposit ₹${r.deposit})`;
  await deliver(user, `✅ RentLoop booking confirmed!\nItem: ${p.title}\nDuration: ${duration(r)}\n${pay}\nBooking ID: RL-${r.id}\nReturn the item on ${fmt(r.endDate)} in good condition to get your deposit back.\nHelp: ${process.env.CONTACT_PHONE || ""}`);
}
// Cash-on-delivery request received
async function bookingRequested(r, p, user) {
  await deliver(user, `📩 RentLoop request received!\nItem: ${p.title}\nDuration: ${duration(r)}\nPay cash on delivery: ₹${r.total} (incl. refundable deposit ₹${r.deposit})\nBooking ID: RL-${r.id}\nWe will call you shortly to confirm.\nHelp: ${process.env.CONTACT_PHONE || ""}`);
}
module.exports = { bookingConfirmed, bookingRequested };

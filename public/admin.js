// RentLoop Admin Dashboard
// Products, bookings, manual UPI verification, COD,
// owner requests, product review and commission AI.

const u = user();

if (!u || u.role !== "admin") {
  location.href = "/login.html?next=admin.html";
}

const F = [
  "title", "category", "description", "actualPrice",
  "rentPrice", "durationUnit", "minUnits", "maxUnits",
  "deposit", "condition", "city", "area", "images",
  "ownerName", "ownerPhone", "commissionPct", "status"
];

let items = [];
let leads = [];
let categories = [];

// HELPERS
const get = (id) => document.getElementById(id);

const safeImages = (images) => {
  if (Array.isArray(images)) return images;
  if (typeof images === "string") {
    try {
      const parsed = JSON.parse(images);
      return Array.isArray(parsed) ? parsed : [images];
    } catch {
      return images.split(/\r?\n/).filter(Boolean);
    }
  }
  return [];
};

const imageAllowed = (value) => {
  return /^https:\/\/|^data:image\/(png|jpe?g|webp);base64,/i.test(value);
};

const imageHTML = (src, className = "review-image") => {
  if (!imageAllowed(src)) return "";

  return `<img
    class="${className}"
    src="${esc(src)}"
    alt="Product image"
    loading="lazy"
    onerror="this.style.display='none'">`;
};

// TABS
$$(".tabs button").forEach((b) => {
  b.onclick = () => {
    $$(".tabs button").forEach((x) => {
      x.classList.toggle("on", x === b);
    });

    ["over", "items", "book", "leads"].forEach((s) => {
      $("#" + s).classList.toggle("hide", s !== b.dataset.t);
    });

    if (b.dataset.t === "book") loadBookings();
    if (b.dataset.t === "items") loadItems();
    if (b.dataset.t === "leads") loadLeads();
  };
});

// OVERVIEW
async function loadOver() {
  const [s, q, m] = await Promise.all([
    api("/api/admin/stats"),
    api("/api/admin/qr"),
    api("/api/admin/ml")
  ]);

  $("#stats").innerHTML = [
    ["Bookings", s.bookings],
    ["Active rentals", s.active],
    ["Revenue", money(s.revenue)],
    ["Commission earned", money(s.commission)],
    ["Commission pending", money(s.commissionPending)],
    ["Owners' payout", money(s.ownerPayout)],
    ["COD to confirm", s.reserved],
    ["New lender requests", s.newLeads],
    ["Items", s.items],
    ["Users", s.users],
    ["Refunds due", s.refundsDue]
  ].map(([k, v]) =>
    `<div class="stat"><b>${v}</b>${k}</div>`
  ).join("");

  $("#qr").src = q.image;
  $("#qrurl").textContent = q.url;

  mlInfo(m);
}

const mlInfo = (m) => {
  $("#mlinfo").innerHTML =
    `Ridge regression · trained on ${m.samples} examples ` +
    `(${m.realExamples} real decisions)<br>` +
    `Avg error ±${m.mae}% · fit R² ${m.r2}<br>` +
    `Last trained ${new Date(m.trainedAt).toLocaleString("en-IN")}`;
};

$("#retrain").onclick = async () => {
  try {
    const m = await api("/api/admin/ml/retrain", {
      method: "POST"
    });

    mlInfo(m);
    toast("Model retrained");
  } catch (e) {
    toast(e.message);
  }
};

// PRODUCT MANAGEMENT
const fmsg = (t, ok) => {
  const m = $("#fmsg");
  m.textContent = t;
  m.className = "msg " + (ok ? "success" : "error");
};

const body = () =>
  Object.fromEntries(F.map((k) => [k, $("#" + k).value]));

async function loadItems() {
  items = await api("/api/products/admin/list");

  $("#ilist").innerHTML = items.map((p) => `
    <tr>
      <td>
        <b>${esc(p.title)}</b><br>
        <span class="muted">
          ${esc(p.category)} · ${esc(p.city || "")}
        </span>
        ${p.status === "hidden"
          ? ' <span class="tag w">hidden</span>'
          : ""}
      </td>

      <td>${money(p.rentPrice)}/${esc(p.durationUnit)}</td>
      <td>${money(p.actualPrice)}</td>

      <td>
        ${p.commissionPct}%
        ${p.commissionManual
          ? '<span class="tag">manual</span>'
          : '<span class="tag b">AI</span>'}
        <br>
        <span class="muted">
          We earn ${money(Math.round(p.rentPrice * p.commissionPct / 100))}
          per ${esc(p.durationUnit)}
        </span>
      </td>

      <td>
        ${esc(p.ownerName || "-")}<br>
        <span class="muted">${esc(p.ownerPhone || "")}</span>
      </td>

      <td>${p.timesRented}×</td>

      <td>
        <button class="btn sm g" data-edit="${p.id}">Edit</button>
        <button class="btn sm red" data-del="${p.id}">Remove</button>
      </td>
    </tr>
  `).join("") ||
    '<tr><td colspan="7" class="empty">No items yet.</td></tr>';
}

function reset() {
  $("#f").reset();
  $("#eid").value = "";
  $("#ftitle").textContent = "Add item";
  $("#cancel").classList.add("hide");
}

$("#cancel").onclick = reset;

$("#f").addEventListener("submit", async (e) => {
  e.preventDefault();

  const id = $("#eid").value;

  try {
    await api(
      id ? "/api/products/" + id : "/api/products",
      {
        method: id ? "PUT" : "POST",
        body: body()
      }
    );

    fmsg("Saved ✔", true);
    reset();

    await loadItems();
  } catch (err) {
    fmsg(err.message);
  }
});

$("#suggest").onclick = async () => {
  try {
    const result = await api(
      "/api/products/admin/suggest-commission",
      {
        method: "POST",
        body: body()
      }
    );

    $("#commissionPct").value = result.commissionPct;
    earn();
  } catch (e) {
    fmsg(e.message);
  }
};

// ADMIN CLICK ACTIONS
document.addEventListener("click", async (e) => {

  // EDIT PRODUCT
  const ed = e.target.closest("[data-edit]");

  if (ed) {
    const p = items.find((x) => x.id == ed.dataset.edit);
    if (!p) return;

    F.forEach((k) => {
      $("#" + k).value =
        k === "images"
          ? safeImages(p.images).join("\n")
          : p[k] ?? "";
    });

    $("#eid").value = p.id;

    earn();

    $("#ftitle").textContent = "Edit item #" + p.id;
    $("#cancel").classList.remove("hide");

    scrollTo({ top: 0, behavior: "smooth" });
    return;
  }

  // DELETE PRODUCT
  const del = e.target.closest("[data-del]");

  if (del) {
    if (!confirm("Remove this item from the website?")) return;

    try {
      await api("/api/products/" + del.dataset.del, {
        method: "DELETE"
      });

      await loadItems();
      toast("Item removed");
    } catch (er) {
      toast(er.message);
    }

    return;
  }

  // REVIEW OWNER REQUEST
  const review = e.target.closest("[data-lead-review]");

  if (review) {
    openLeadReview(review.dataset.leadReview);
    return;
  }

  // DELETE OWNER REQUEST
  const leadDel = e.target.closest("[data-lead-del]");

  if (leadDel) {
    if (!confirm("Delete this owner request?")) return;

    try {
      leadDel.disabled = true;

      await api("/api/leads/admin/" + leadDel.dataset.leadDel, {
        method: "DELETE"
      });

      toast("Owner request deleted.");

      await loadLeads();
      await loadOver();
    } catch (er) {
      toast(er.message);
      leadDel.disabled = false;
    }

    return;
  }

  // VERIFY UPI OR MARK COD CASH COLLECTED
  const pay = e.target.closest("[data-pay]");

  if (pay) {
    const id = pay.dataset.pay;
    const paymentType = pay.dataset.paymentType;

    if (paymentType === "upi") {
      const confirmed = confirm(
        "Have you checked your actual Paytm/bank account records and confirmed that this UPI transaction was received?"
      );

      if (!confirmed) return;

      if (!pay.dataset.transactionId) {
        toast("No UPI transaction ID submitted.");
        return;
      }

      try {
        pay.disabled = true;
        pay.textContent = "Verifying...";

        await api("/api/bookings/admin/" + id, {
          method: "PUT",
          body: { paymentStatus: "paid" }
        });

        toast("UPI payment verified and booking updated.");

        await loadBookings();
        await loadOver();
      } catch (er) {
        toast(er.message);
        pay.disabled = false;
        pay.textContent = "Verify UPI & Confirm";
      }

      return;
    }

    if (paymentType === "cod") {
      if (!confirm("Have you actually collected the cash?")) return;

      try {
        pay.disabled = true;

        await api("/api/bookings/admin/" + id, {
          method: "PUT",
          body: { paymentStatus: "paid" }
        });

        toast("Cash collection recorded.");

        await loadBookings();
        await loadOver();
      } catch (er) {
        toast(er.message);
        pay.disabled = false;
      }

      return;
    }
  }

  // DELETE BOOKING
  const bookingDel = e.target.closest("[data-book-del]");

  if (bookingDel) {
    if (!confirm("Delete this unpaid booking request? This cannot be undone.")) return;

    try {
      bookingDel.disabled = true;

      await api("/api/bookings/admin/" + bookingDel.dataset.bookDel, {
        method: "DELETE"
      });

      toast("Booking removed.");

      await loadBookings();
      await loadOver();
    } catch (er) {
      toast(er.message);
      bookingDel.disabled = false;
    }

    return;
  }

  // BOOKING STATUS ACTIONS
  const act = e.target.closest("[data-act]");

  if (act) {
    const [id, status] = act.dataset.act.split(":");

    let note = "";
    let refund = false;

    if (status === "closed") {
      note = prompt("Any damage? Leave empty if there is none.");
      if (note === null) return;

      refund = confirm(
        note
          ? "Refund the deposit anyway?"
          : "No damage. Refund the deposit now?"
      );
    }

    if (
      status === "cancelled" &&
      !confirm("Have you completed the required cancellation/refund process?")
    ) return;

    try {
      act.disabled = true;

      await api("/api/bookings/admin/" + id, {
        method: "PUT",
        body: {
          status,
          damageNote: note,
          depositRefunded: refund
        }
      });

      toast("Booking updated.");

      await loadBookings();
      await loadOver();
    } catch (er) {
      toast(er.message);
      act.disabled = false;
    }
  }
});

// BOOKINGS
async function loadBookings() {
  const rows = await api("/api/bookings/admin/all");

  $("#blist").innerHTML = rows.map((r) => {
    const product = r.Product || r.product || {};
    const customer = r.User || r.user || {};
    const owner = r.owner || {};

    const isCOD = r.paymentMethod === "cod";
    const isUPI = r.paymentMethod === "online";

    const paymentLabel = isCOD ? "COD" : "UPI QR";

    let transactionInfo = "";

    if (isUPI) {
      transactionInfo = `
        <br>
        <span class="muted">
          UPI Txn ID:
          <b>${esc(r.upiTransactionId || "Not submitted")}</b>
        </span>
      `;
    }

    let actionHTML = "";

    if (r.status === "reserved" && isCOD) {
      actionHTML = `
        <button class="btn sm" data-act="${r.id}:active">
          Confirm (after call)
        </button>
        <button class="btn sm red" data-act="${r.id}:cancelled">
          Cancel
        </button>
      `;
    } else if (
      r.status === "pending" &&
      isUPI &&
      r.paymentStatus !== "paid"
    ) {
      if (r.upiTransactionId) {
        actionHTML = `
          <button
            class="btn sm o"
            data-pay="${r.id}"
            data-payment-type="upi"
            data-transaction-id="${esc(r.upiTransactionId)}">
            Verify UPI & Confirm
          </button>
        `;
      } else {
        actionHTML = `<span class="muted">Waiting for customer payment</span>`;
      }
    } else if (r.status === "active") {
      if (r.paymentStatus === "unpaid" && isCOD) {
        actionHTML += `
          <button class="btn sm o"
            data-pay="${r.id}"
            data-payment-type="cod">
            Cash collected
          </button>
        `;
      }

      actionHTML += `
        <button class="btn sm" data-act="${r.id}:returned">
          Mark returned
        </button>
      `;
    } else if (r.status === "returned") {
      actionHTML = `
        <button class="btn sm o" data-act="${r.id}:closed">
          Close + deposit
        </button>
      `;
    } else if (r.status === "refund_due") {
      actionHTML = `<span class="muted">Refund required</span>`;
    }

    const statusClass =
      r.status === "refund_due"
        ? "r"
        : r.status === "active"
          ? "b"
          : "";

    return `
      <tr>
        <td>RL-${r.id}</td>

        <td>
          <b>${esc(product.title || "-")}</b><br>
          <span class="muted">
            Owner: ${esc(product.ownerName || owner.name || "-")}
            ${esc(product.ownerPhone || owner.phone || "")}
          </span>
        </td>

        <td>
          ${esc(customer.name || "-")}<br>
          <span class="muted">
            ${esc(customer.phone || "")}<br>
            ${esc(customer.email || "")}
          </span>
        </td>

        <td>
          ${fmtDate(r.startDate)}<br>
          → ${fmtDate(r.endDate)}
        </td>

        <td>
          <b>${money(r.total)}</b><br>
          ${paymentLabel} · <b>${esc(r.paymentStatus)}</b>
          ${transactionInfo}
          <br>
          <span class="muted">
            Our ${money(r.commissionAmount)} (${r.commissionPct}%)
            <br>
            Owner gets ${money(r.ownerPayout)}
          </span>
        </td>

        <td>
          <span class="tag ${statusClass}">${esc(r.status)}</span>
          ${r.damageNote
            ? `<br><span class="muted">${esc(r.damageNote)}</span>`
            : ""}
        </td>

        <td>
          ${actionHTML}

          ${
            r.paymentStatus !== "paid" &&
            ["pending", "reserved", "cancelled", "expired"].includes(r.status)
              ? `<br><button class="btn sm red" data-book-del="${r.id}">Delete</button>`
              : ""
          }
        </td>
      </tr>
    `;
  }).join("") ||
    '<tr><td colspan="7" class="empty">No bookings yet.</td></tr>';
}

// OWNER REQUESTS
async function loadLeads() {
  leads = await api("/api/leads/admin");

  $("#llist").innerHTML = leads.map((l) => {
    const details = l.productDetails || l;
    const images = safeImages(l.images || details.images);

    const title =
      details.title ||
      l.itemName ||
      "Untitled product";

    const rent =
      details.rentPrice ||
      l.expectedRent ||
      "-";

    const city =
      details.city ||
      l.city ||
      "-";

    const photoHTML = images
      .slice(0, 4)
      .map((src) => imageHTML(src, "review-image"))
      .join("");

    const isListed = l.status === "listed";

    return `
      <tr>
        <td>
          ${l.createdAt
            ? new Date(l.createdAt).toLocaleDateString("en-IN")
            : "-"}
        </td>

        <td>
          ${esc(l.name || details.ownerName || "-")}<br>
          <a href="tel:${esc(l.phone || details.ownerPhone || "")}">
            ${esc(l.phone || details.ownerPhone || "")}
          </a>
        </td>

        <td>
          <b>${esc(title)}</b><br>
          <span class="muted">${esc(details.category || "")}</span>
        </td>

        <td>${money(rent)}</td>

        <td>
          ${esc(city)}
          ${details.area ? "<br>" + esc(details.area) : ""}
        </td>

        <td>
          <div class="lead-images">${photoHTML}</div>
          <span class="muted">${images.length} photo(s)</span>
        </td>

        <td>
          <span class="tag">${esc(l.status || "new")}</span>
        </td>

        <td>
          ${
            !isListed
              ? `<button class="btn sm" data-lead-review="${l.id}">
                   Review & Accept
                 </button>`
              : '<span class="tag b">Published</span>'
          }

          <br>

          <button class="btn sm red"
            data-lead-del="${l.id}">
            Delete
          </button>
        </td>
      </tr>
    `;
  }).join("") ||
    '<tr><td colspan="8" class="empty">No requests yet.</td></tr>';
}

// OPEN REVIEW MODAL
function openLeadReview(id) {
  const lead = leads.find((l) => String(l.id) === String(id));

  if (!lead) {
    toast("Owner request not found.");
    return;
  }

  const d = lead.productDetails || lead;
  const images = safeImages(lead.images || d.images);

  $("#reviewLeadId").value = lead.id;

  $("#reviewTitle").value =
    d.title || lead.itemName || "";

  $("#reviewCategory").value =
    d.category || categories[0] || "";

  $("#reviewDescription").value =
    d.description || lead.note || "";

  $("#reviewActualPrice").value =
    d.actualPrice || "";

  $("#reviewRentPrice").value =
    d.rentPrice || lead.expectedRent || "";

  $("#reviewDurationUnit").value =
    d.durationUnit || "day";

  $("#reviewMinUnits").value =
    d.minUnits || 1;

  $("#reviewMaxUnits").value =
    d.maxUnits || 30;

  $("#reviewDeposit").value =
    d.deposit || 0;

  $("#reviewCondition").value =
    d.condition || "good";

  $("#reviewCity").value =
    d.city || lead.city || "";

  $("#reviewArea").value =
    d.area || "";

  $("#reviewOwnerName").value =
    lead.name || d.ownerName || "";

  $("#reviewOwnerPhone").value =
    lead.phone || d.ownerPhone || "";

  $("#reviewCommissionPct").value =
    d.commissionPct || "";

  $("#reviewStatus").value =
    d.status === "hidden" ? "hidden" : "available";

  $("#reviewImages").value = images.join("\n");

  renderReviewImages();

  reviewEarn();

  $("#reviewMessage").textContent = "";
  $("#leadReviewModal").classList.add("show");
}

// IMAGE PREVIEW
function renderReviewImages() {
  const images = $("#reviewImages").value
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean);

  $("#reviewImagePreview").innerHTML = images
    .map((src) => imageHTML(src))
    .join("");
}

$("#reviewImages").addEventListener("input", renderReviewImages);

// CLOSE MODAL
$("#closeLeadReview").onclick = () => {
  $("#leadReviewModal").classList.remove("show");
};

$("#leadReviewModal").addEventListener("click", (e) => {
  if (e.target.id === "leadReviewModal") {
    $("#leadReviewModal").classList.remove("show");
  }
});

// COMMISSION PREVIEW
function reviewEarn() {
  const rent = +$("#reviewRentPrice").value || 0;
  const commission = +$("#reviewCommissionPct").value || 0;

  const ours = Math.round(rent * commission / 100);

  $("#reviewEarn").innerHTML = rent
    ? `Customer pays ${money(rent)} per
       ${esc($("#reviewDurationUnit").value)}
       → <b>we earn ${money(ours)}</b>
       (${commission}%),
       owner gets ${money(rent - ours)}`
    : "";
}

[
  "reviewRentPrice",
  "reviewCommissionPct",
  "reviewDurationUnit"
].forEach((id) => {
  $("#" + id).addEventListener("input", reviewEarn);
});

// SUGGEST COMMISSION FOR REVIEW
$("#reviewSuggest").onclick = async () => {
  try {
    const payload = getReviewPayload();

    const result = await api(
      "/api/products/admin/suggest-commission",
      {
        method: "POST",
        body: payload
      }
    );

    $("#reviewCommissionPct").value = result.commissionPct;

    reviewEarn();
  } catch (e) {
    toast(e.message);
  }
};

// GET FINAL REVIEW FORM DATA
function getReviewPayload() {
  const images = $("#reviewImages").value
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean);

  return {
    title: $("#reviewTitle").value.trim(),
    category: $("#reviewCategory").value,
    description: $("#reviewDescription").value.trim(),

    actualPrice: Number($("#reviewActualPrice").value),
    rentPrice: Number($("#reviewRentPrice").value),

    durationUnit: $("#reviewDurationUnit").value,

    minUnits: Number($("#reviewMinUnits").value || 1),
    maxUnits: Number($("#reviewMaxUnits").value || 30),

    deposit: Number($("#reviewDeposit").value || 0),
    condition: $("#reviewCondition").value,

    city: $("#reviewCity").value.trim(),
    area: $("#reviewArea").value.trim(),

    images,

    ownerName: $("#reviewOwnerName").value.trim(),
    ownerPhone: $("#reviewOwnerPhone").value.trim(),

    commissionPct: $("#reviewCommissionPct").value === ""
      ? null
      : Number($("#reviewCommissionPct").value),

    status: $("#reviewStatus").value
  };
}

// CONFIRM AND PUBLISH PRODUCT
$("#leadReviewForm").addEventListener("submit", async (e) => {
  e.preventDefault();

  const id = $("#reviewLeadId").value;
  const button = $("#confirmLeadPublish");

  const payload = getReviewPayload();

  if (!payload.title || !payload.category) {
    toast("Enter product name and category.");
    return;
  }

  if (
    !Number.isFinite(payload.actualPrice) ||
    payload.actualPrice <= 0 ||
    !Number.isFinite(payload.rentPrice) ||
    payload.rentPrice <= 0
  ) {
    toast("Enter valid actual price and rent price.");
    return;
  }

  if (payload.minUnits < 1 || payload.maxUnits < payload.minUnits) {
    toast("Check the minimum and maximum duration.");
    return;
  }

  if (payload.images.length > 5) {
    toast("Maximum 5 product photos are allowed.");
    return;
  }

  if (payload.images.some((src) => !imageAllowed(src))) {
    toast("Use HTTPS image URLs or supported image data.");
    return;
  }

  if (!payload.ownerName || !payload.ownerPhone) {
    toast("Owner name and mobile number are required.");
    return;
  }

  try {
    button.disabled = true;
    button.textContent = "Publishing...";

    await api("/api/leads/admin/" + id + "/accept", {
      method: "POST",
      body: payload
    });

    toast("Product successfully published!");

    $("#leadReviewModal").classList.remove("show");

    await loadLeads();
    await loadItems();
    await loadOver();

    // Switch to Products tab
    const productsTab = document.querySelector(
      '.tabs button[data-t="items"]'
    );

    if (productsTab) productsTab.click();

  } catch (err) {
    $("#reviewMessage").textContent = err.message;
    $("#reviewMessage").className = "msg error";
    toast(err.message);

  } finally {
    button.disabled = false;
    button.textContent = "Confirm & Publish Product";
  }
});

// INITIAL LOAD
(async () => {
  try {
    const meta = await api("/api/products/meta");

    categories = meta.categories || [];

    const categoryHTML = categories
      .map((c) => `<option value="${esc(c)}">${esc(c)}</option>`)
      .join("");

    $("#category").innerHTML = categoryHTML;
    $("#reviewCategory").innerHTML = categoryHTML;

    await Promise.all([
      loadOver(),
      loadItems()
    ]);

  } catch (e) {
    toast(e.message);
  }
})();

// LIVE COMMISSION PREVIEW
const earn = () => {
  const rent = +$("#rentPrice").value || 0;
  const commission = +$("#commissionPct").value || 0;

  const ours = Math.round(rent * commission / 100);

  $("#earn").innerHTML = rent
    ? `Customer pays ${money(rent)} per
       ${esc($("#durationUnit").value)}
       → <b>we earn ${money(ours)}</b>
       (${commission}%),
       owner gets ${money(rent - ours)}`
    : "";
};

["rentPrice", "commissionPct", "durationUnit"].forEach((id) => {
  $("#" + id).addEventListener("input", earn);
});

$("#suggest").addEventListener("click", () => {
  setTimeout(earn, 700);
});
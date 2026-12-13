
// My Rentals: booking history, payment status and reviews

if (!localStorage.getItem("token")) {
  location.href = "/login.html?next=rentals.html";
}

const qp = new URLSearchParams(location.search);

if (qp.get("paid")) {
  $("#ok").style.display = "block";
}

if (qp.get("cod")) {
  $("#ok").textContent =
    "✅ Booking requested! We will call you shortly to confirm. Pay cash when you receive the item.";
  $("#ok").style.display = "block";
}

// Booking status labels
const LABEL = {
  pending: ["Payment pending", "w"],
  reserved: ["Requested - we will call you", "w"],
  active: ["Active", "b"],
  returned: ["Returned - being checked", "w"],
  closed: ["Completed", "b"],
  refund_due: ["Refund in progress", "r"],
  cancelled: ["Cancelled", "r"],
  expired: ["Payment expired", "r"]
};

// Render individual rental card
function rentalCard(r) {
  const [statusText, statusClass] = LABEL[r.status] || [r.status, ""];
  const p = r.Product || {};

  // Allow reviews only for completed rentals
  const reviewSection = !r.Review && r.status === "closed"
    ? `
      <div class="rental-review">
        <h4>How was your rental experience?</h4>

        <select data-rate="${r.id}" data-p="${p.id}">
          <option value="">Rate this item</option>
          ${[5, 4, 3, 2, 1].map(n =>
            `<option value="${n}">${"★".repeat(n)} (${n}/5)</option>`
          ).join("")}
        </select>

        <input
          data-c="${r.id}"
          placeholder="Write a short review (optional)"
          aria-label="Write a review"
        >

        <small>Select a rating to submit your review.</small>
      </div>
    `
    : r.Review
      ? `
        <div class="rental-existing-review">
          <span class="stars">${stars(r.Review.rating)}</span>
          <span class="muted">Your rating</span>
        </div>
      `
      : "";

  return `
    <article class="box rental-card">

      <div class="rental-card-main">

        <img
          class="rental-image"
          src="${esc(img(p))}"
          alt="${esc(p.title || "Rental item")}"
        >

        <div class="rental-details">

          <div class="rental-title-row">
            <h3>${esc(p.title || "Rental item")}</h3>
            <span class="tag ${statusClass}">${esc(statusText)}</span>
          </div>

          <p class="rental-booking-id">
            Booking ID: RL-${esc(r.id)}
          </p>

          <div class="rental-info-grid">

            <div class="rental-info">
              <span>Rental duration</span>
              <strong>
                ${esc(String(r.units))}
                ${esc(unitName(r.unitType, r.units))}
              </strong>
            </div>

            <div class="rental-info">
              <span>Start date</span>
              <strong>${fmtDate(r.startDate)}</strong>
            </div>

            <div class="rental-info">
              <span>Return date</span>
              <strong>${fmtDate(r.endDate)}</strong>
            </div>

            <div class="rental-info">
              <span>Payment</span>

              <strong>
                ${
                  r.paymentStatus === "paid"
                    ? "Paid"
                    : r.paymentMethod === "cod"
                      ? "Cash on handover"
                      : "Payment pending"
                }
              </strong>
            </div>

          </div>

          <div class="rental-price-details">

            <div>
              <span>Rental amount</span>
              <strong>${money(r.total)}</strong>
            </div>

            <div>
              <span>Refundable deposit</span>
              <strong>${money(r.deposit)}</strong>
            </div>

          </div>

          ${
            r.depositRefunded
              ? `<p class="refund-note">✓ Deposit refunded</p>`
              : ""
          }

        </div>

      </div>

      ${reviewSection}

    </article>
  `;
}

// Load customer's rentals
async function load() {
  const list = $("#list");

  try {
    const rows = await api("/api/bookings/mine");

    if (!Array.isArray(rows) || rows.length === 0) {
      list.innerHTML = `
        <div class="rentals-empty">
          <div class="empty-icon">🛍️</div>

          <h3>No rentals yet</h3>

          <p>
            You haven't booked any items.
            Explore our collection and find something you need.
          </p>

          <a href="/" class="browse-btn">Explore Items</a>
        </div>
      `;

      return;
    }

    list.innerHTML = rows.map(rentalCard).join("");

  } catch (e) {

    list.innerHTML = `
      <div class="rentals-empty">

        <h3>Unable to load your rentals</h3>

        <p>${esc(e.message)}</p>

        <button class="btn" id="retryRentals">
          Try Again
        </button>

      </div>
    `;

    $("#retryRentals")?.addEventListener("click", load);
  }
}

// Submit a review when the customer selects a rating
document.addEventListener("change", async (e) => {

  const select = e.target.closest("[data-rate]");

  if (!select || !select.value) return;

  select.disabled = true;

  try {

    const commentInput =
      $(`[data-c="${select.dataset.rate}"]`);

    await api(
      `/api/products/${select.dataset.p}/reviews`,
      {
        method: "POST",

        body: {
          rentalId: select.dataset.rate,
          rating: select.value,
          comment: commentInput ? commentInput.value : ""
        }
      }
    );

    toast("Thanks for your review!");

    await load();

  } catch (err) {

    toast(err.message);

    select.disabled = false;
  }
});

// Initial load
load();

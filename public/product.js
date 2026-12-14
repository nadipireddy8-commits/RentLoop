// RentLoop product details, booking, manual UPI QR payment and reviews

const id = new URLSearchParams(location.search).get("id");

const method = () =>
  (document.querySelector("[name=pm]:checked") || {}).value || "online";

let P;
let cfg = {
  contactPhone: "",
  upiId: "6305077389@ptaxis",
  upiQrUrl: "/images/rentloop-upi-qr.png",
  upiEnabled: true
};

let quote = null;
let quoteRequest = 0;
let currentBooking = null;

(async function loadProduct() {
  try {
    if (!id) throw new Error("Product ID is missing.");

    [P, cfg] = await Promise.all([
      api("/api/products/" + encodeURIComponent(id)),
      api("/api/config")
    ]);

    document.title = P.title + " | RentLoop";
    render();
  } catch (e) {
    $("#main").innerHTML = `
      <div class="empty">
        <h2>Product unavailable</h2>
        <p>${esc(e.message)}</p>
        <a href="/" class="btn">Back to home</a>
      </div>
    `;
  }
})();

function render() {
  const u = user();
  const imgs = P.images && P.images.length
    ? P.images
    : ["/placeholder.svg"];

  const today = new Date(
    Date.now() + 5.5 * 3600e3
  ).toISOString().slice(0, 10);

  const phone = cfg.contactPhone || "";
  const digits = phone.replace(/\D/g, "");

  const whatsappNumber = digits.length === 10
    ? "91" + digits
    : digits;

  const whatsappURL =
    `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(
      `Hi, I want to rent "${P.title}" (Item #${P.id}) from RentLoop.`
    )}`;

  $("#main").innerHTML = `
    <div class="cols">

      <div>
        <div class="gallery">
          <img id="big" src="${esc(imgs[0])}" alt="${esc(P.title)}">
          <div class="thumbs">
            ${imgs.map((s) => `
              <img src="${esc(s)}" alt="${esc(P.title)}">
            `).join("")}
          </div>
        </div>

        <div class="box" style="margin-top:16px">
          <h3 style="margin-top:0">About this item</h3>
          <p>${esc(P.description || "No description yet.")}</p>

          <span class="tag">${esc(P.category)}</span>
          <span class="tag b">Condition: ${esc(P.condition)}</span>

          <p class="muted">
            📍 ${esc(
              [P.area, P.city].filter(Boolean).join(", ") ||
              "Location on request"
            )}
          </p>
        </div>

        <div class="box">
          <h3 style="margin-top:0">Reviews</h3>
          <div id="reviews"></div>
        </div>
      </div>

      <div>
        <div class="box">
          <h1 style="margin:0 0 6px;font-size:24px">
            ${esc(P.title)}
          </h1>

          <div class="muted">
            ${
              P.ratingCount
                ? `<span class="stars">${stars(P.ratingAvg)}</span>
                   ${P.ratingAvg} (${P.ratingCount} reviews)`
                : "No ratings yet"
            }
          </div>

          <div style="margin:10px 0">
            <span class="price" style="font-size:26px">
              ${money(P.rentPrice)}
              <small>/ ${esc(P.durationUnit)}</small>
            </span>
            <span class="strike">
              New price ${money(P.actualPrice)}
            </span>
          </div>

          <p class="muted" style="margin:4px 0">
            📍 ${esc(
              [P.area, P.city].filter(Boolean).join(", ") ||
              "Location on request"
            )}
            <br>
            ⏱ Rent for ${P.minUnits} to ${P.maxUnits}
            ${esc(P.durationUnit)}s
            · Refundable deposit ${money(P.deposit)}
            <br>
            ✅ ${
              P.busy && P.busy.length
                ? "Available (some dates are booked)"
                : "Available now"
            }
          </p>

          ${
            P.busy && P.busy.length
              ? `<p class="muted">
                  Booked:
                  ${P.busy.map((b) =>
                    fmtDate(b.startDate) + " – " + fmtDate(b.endDate)
                  ).join(", ")}
                </p>`
              : ""
          }

          ${
            phone
              ? `<div class="row" style="margin-top:12px">
                  <a class="btn g" href="tel:${esc(phone)}">
                    📞 Call ${esc(phone)}
                  </a>
                  <a class="btn g"
                     target="_blank"
                     rel="noopener"
                     href="${esc(whatsappURL)}">
                    💬 WhatsApp
                  </a>
                </div>`
              : ""
          }
        </div>

        <div class="box">
          <h3 style="margin-top:0">Book this item</h3>

          <div class="row">
            <div>
              <label>Start date</label>
              <input
                type="date"
                id="start"
                min="${today}"
                value="${today}"
              >
            </div>

            <div>
              <label>How many ${esc(P.durationUnit)}s?</label>
              <input
                type="number"
                id="units"
                min="${P.minUnits}"
                max="${P.maxUnits}"
                value="${P.minUnits}"
              >
            </div>
          </div>

          <div id="qbox" class="muted" style="margin:12px 0">
            Calculating price...
          </div>

          <label>Payment method</label>

          <div class="row">
            <label class="box"
              style="margin:0;padding:10px;cursor:pointer;font-weight:500">
              <input
                type="radio"
                name="pm"
                value="online"
                checked
                style="width:auto"
              >
              UPI QR Payment
              <br>
              <span class="muted">
                Pay using Paytm, PhonePe, GPay or any UPI app.
              </span>
            </label>

            <label class="box"
              style="margin:0;padding:10px;cursor:pointer;font-weight:500">
              <input
                type="radio"
                name="pm"
                value="cod"
                style="width:auto"
              >
              Cash on delivery
              <br>
              <span class="muted">
                Pay at handover. We call to confirm.
              </span>
            </label>
          </div>

          <label>Your mobile (for WhatsApp/SMS updates)</label>
          <input
            id="phone"
            inputmode="numeric"
            maxlength="14"
            placeholder="10-digit mobile"
            value="${esc(u && u.phone || "")}"
          >

          <br>

          <button class="btn full" id="payBtn">
            Continue
          </button>

          <div id="msg" class="msg"></div>

          <div id="paymentPanel"></div>

          <p class="muted">
            The deposit is refunded after the item is returned
            in good condition.
          </p>
        </div>
      </div>
    </div>
  `;

  $$(".thumbs img").forEach((t) => {
    t.onclick = () => {
      $("#big").src = t.src;
    };
  });

  renderReviews();

  $("#start").onchange = getQuote;
  $("#units").oninput = getQuote;

  $("#payBtn").onclick = pay;

  $$("[name=pm]").forEach((radio) => {
    radio.onchange = () => {
      $("#paymentPanel").innerHTML = "";
      setBtn();
    };
  });

  setBtn();
  getQuote();
}

function renderReviews() {
  const reviews = P.reviews || [];

  $("#reviews").innerHTML = reviews.length
    ? reviews.map((r) => `
        <div style="margin-bottom:10px">
          <span class="stars">${stars(r.rating)}</span>
          <b>${esc(r.name)}</b>
          <div>${esc(r.comment)}</div>
        </div>
      `).join("")
    : '<div class="muted">No reviews yet.</div>';
}

async function getQuote() {
  const requestNumber = ++quoteRequest;
  const box = $("#qbox");

  quote = null;
  box.textContent = "Calculating price...";

  try {
    const response = await api("/api/bookings/quote", {
      method: "POST",
      body: {
        productId: P.id,
        units: $("#units").value,
        startDate: $("#start").value
      }
    });

    if (requestNumber !== quoteRequest) return;

    quote = response.quote;

    box.innerHTML = `
      <b>
        ${fmtDate(quote.startDate)}
        →
        ${fmtDate(quote.endDate)}
      </b>
      <br>
      Rent: ${money(quote.rentAmount)}
      <br>
      Refundable deposit: ${money(quote.deposit)}
      <br>
      <b style="font-size:18px;color:var(--pd)">
        Total: ${money(quote.total)}
      </b>
      ${
        response.available
          ? '<span class="tag b">Available</span>'
          : '<span class="tag r">Dates not available</span>'
      }
    `;

    if (!response.available) {
      quote.available = false;
    }
  } catch (e) {
    if (requestNumber !== quoteRequest) return;
    box.textContent = e.message;
  }
}

function say(message, type = "error") {
  const element = $("#msg");
  element.textContent = message;
  element.className = "msg " + type;
}

function setBtn() {
  const btn = $("#payBtn");
  if (!btn) return;

  btn.textContent = method() === "cod"
    ? "Request booking (Cash on delivery)"
    : "Continue to UPI payment";
}

/*
 * CREATE BOOKING
 */
async function pay() {
  if (!user()) {
    location.href =
      "/login.html?next=" +
      encodeURIComponent("product.html?id=" + id);
    return;
  }

  if (!quote) {
    say("Please wait while the price is calculated.");
    return;
  }

  if (quote.available === false) {
    say("These dates are not available. Please select other dates.");
    return;
  }

  const phone = $("#phone").value.trim();

  if (!phone || phone.replace(/\D/g, "").length !== 10) {
    say("Please enter a valid 10-digit mobile number.");
    return;
  }

  const btn = $("#payBtn");
  btn.disabled = true;
  btn.textContent = "Please wait...";

  $("#paymentPanel").innerHTML = "";
  say("");

  try {
    const booking = await api("/api/bookings", {
      method: "POST",
      body: {
        productId: P.id,
        units: $("#units").value,
        startDate: $("#start").value,
        phone,
        paymentMethod: method()
      }
    });

    currentBooking = booking;

    if (booking.paymentMethod === "cod") {
      say(
        "Your COD booking request has been created successfully.",
        "success"
      );

      $("#paymentPanel").innerHTML = `
        <div class="box" style="margin-top:14px">
          <h3>Booking request submitted!</h3>
          <p>Booking ID: <b>#${esc(booking.rentalId)}</b></p>
          <p>
            Payment method: Cash on delivery
          </p>
          <p>
            Total: <b>${money(booking.total)}</b>
          </p>
          <p class="muted">
            Our team will contact you to confirm your booking.
          </p>
          <a href="/rentals.html" class="btn full">
            View my rentals
          </a>
        </div>
      `;

      btn.disabled = false;
      setBtn();
      return;
    }

    showUPIPayment(booking);

    say(
      "Booking created. Complete your UPI payment and submit the transaction ID.",
      "success"
    );

  } catch (e) {
    say(e.message);
    btn.disabled = false;
    setBtn();
    await getQuote();
  }
}

/*
 * SHOW UPI QR PAYMENT
 */
function showUPIPayment(booking) {
  const panel = $("#paymentPanel");

  const qrUrl = booking.upiQrUrl || cfg.upiQrUrl;
  const upiId = booking.upiId || cfg.upiId;

  panel.innerHTML = `
    <div class="box" style="margin-top:16px;text-align:center">

      <h3>Complete your UPI payment</h3>

      <p>
        Booking ID:
        <b>#${esc(booking.rentalId)}</b>
      </p>

      <h2 style="color:var(--pd)">
        ${money(booking.total)}
      </h2>

      <p class="muted">
        Scan this QR code using any UPI application.
      </p>

      <img
        src="${esc(qrUrl)}"
        alt="RentLoop UPI QR Code"
        style="
          width:220px;
          max-width:100%;
          display:block;
          margin:15px auto;
          border:1px solid #ddd;
          border-radius:12px;
          padding:8px;
          background:white;
        "
        onerror="this.style.display='none';
          document.getElementById('qrError').style.display='block';"
      >

      <p id="qrError" class="muted" style="display:none">
        QR image is not available. You can use the UPI ID below.
      </p>

      <p>
        UPI ID:
        <b id="upiText">${esc(upiId)}</b>
      </p>

      <button class="btn g" id="copyUPI" type="button">
        Copy UPI ID
      </button>

      <a
        class="btn"
        href="${esc(booking.upiLink || "#")}"
        style="display:block;margin-top:10px"
      >
        Open UPI App
      </a>

      <hr style="margin:18px 0">

      <h3>Submit transaction details</h3>

      <p class="muted">
        After completing the payment, enter your UPI transaction ID.
      </p>

      <label style="text-align:left">
        UPI Transaction ID
      </label>

      <input
        id="upiTransactionId"
        type="text"
        maxlength="100"
        placeholder="Enter UPI transaction ID"
      >

      <button
        class="btn full"
        id="submitUPI"
        type="button"
        style="margin-top:12px"
      >
        Submit transaction ID
      </button>

      <div id="upiSubmitMessage" class="msg"></div>

      <p class="muted" style="margin-top:12px">
        Your booking will remain pending until the admin
        verifies your payment.
      </p>
    </div>
  `;

  $("#copyUPI").onclick = async () => {
    try {
      await navigator.clipboard.writeText(upiId);
      say("UPI ID copied.", "success");
    } catch {
      say("Please copy the UPI ID manually.", "error");
    }
  };

  $("#submitUPI").onclick = submitUPITransaction;

  btnEnable();
}

function btnEnable() {
  const btn = $("#payBtn");
  if (!btn) return;

  btn.disabled = false;
  btn.textContent = "Booking created";
}

/*
 * SUBMIT UPI TRANSACTION ID
 */
async function submitUPITransaction() {
  const input = $("#upiTransactionId");
  const submitButton = $("#submitUPI");
  const message = $("#upiSubmitMessage");

  const transactionId = input.value.trim();

  if (!transactionId || transactionId.length < 6) {
    message.textContent = "Please enter a valid transaction ID.";
    message.className = "msg error";
    return;
  }

  submitButton.disabled = true;
  submitButton.textContent = "Submitting...";

  try {
    const result = await api(
      `/api/bookings/${encodeURIComponent(currentBooking.rentalId)}/upi`,
      {
        method: "POST",
        body: {
          transactionId
        }
      }
    );

    message.textContent =
      result.message ||
      "Transaction ID submitted successfully.";

    message.className = "msg success";

    input.disabled = true;
    submitButton.style.display = "none";

    $("#paymentPanel").insertAdjacentHTML(
      "beforeend",
      `
        <div class="box" style="margin-top:12px">
          <h3>Payment verification pending</h3>
          <p>
            Booking ID:
            <b>#${esc(currentBooking.rentalId)}</b>
          </p>
          <p>
            Transaction ID:
            <b>${esc(transactionId)}</b>
          </p>
          <p class="muted">
            The admin will verify the transaction against
            the payment account records.
          </p>
          <a href="/rentals.html" class="btn full">
            View my rentals
          </a>
        </div>
      `
    );

  } catch (e) {
    message.textContent = e.message;
    message.className = "msg error";

    submitButton.disabled = false;
    submitButton.textContent = "Submit transaction ID";
  }
}
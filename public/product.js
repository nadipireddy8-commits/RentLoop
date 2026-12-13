/* =========================================
   RENTLOOP - PRODUCT DETAILS & BOOKING
========================================= */

const id = new URLSearchParams(location.search).get("id");

const method = () =>
    (document.querySelector("[name=pm]:checked") || {}).value || "online";

let P;
let cfg = {
    contactPhone: "",
    paymentsReady: false
};

let quote = null;
let quoteRequest = 0;


/* =========================================
   LOAD PRODUCT
========================================= */

(async function loadProduct() {

    try {

        if (!id) {
            throw new Error("Product ID is missing.");
        }

        [P, cfg] = await Promise.all([

            api("/api/products/" + encodeURIComponent(id)),

            api("/api/config")

        ]);

        document.title = P.title + " | RentLoop";

        render();

    } catch (e) {

        $("#main").innerHTML = `
            <div class="box empty">
                <div style="font-size:40px">🛍️</div>

                <h2>Product unavailable</h2>

                <p>${esc(e.message)}</p>

                <a href="/" class="btn">
                    Back to home
                </a>
            </div>
        `;

    }

})();


/* =========================================
   RENDER PRODUCT
========================================= */

function render() {

    const currentUser = user();

    const imgs =
        P.images && P.images.length
            ? P.images
            : ["/placeholder.svg"];

    const today = new Date(
        Date.now() + 5.5 * 3600e3
    ).toISOString().slice(0, 10);

    const phone = cfg.contactPhone || "";

    const digits = phone.replace(/\D/g, "");

    const whatsappNumber =
        digits.length === 10
            ? "91" + digits
            : digits;

    const whatsappMessage = encodeURIComponent(
        `Hi, I want to rent "${P.title}" (Item #${P.id}) from RentLoop.`
    );

    const whatsappURL =
        `https://wa.me/${whatsappNumber}?text=${whatsappMessage}`;


    $("#main").innerHTML = `

        <div class="cols">

            <!-- LEFT SIDE -->

            <div>

                <!-- IMAGE GALLERY -->

                <div class="gallery">

                    <img
                        id="big"
                        src="${esc(imgs[0])}"
                        alt="${esc(P.title)}"
                    >

                    <div class="thumbs">

                        ${imgs.map((source, index) => `

                            <img
                                src="${esc(source)}"
                                alt="${esc(P.title)} image ${index + 1}"
                                data-image="${index}"
                            >

                        `).join("")}

                    </div>

                </div>


                <!-- DESCRIPTION -->

                <div class="box" style="margin-top:16px">

                    <h3 style="margin-top:0">
                        About this item
                    </h3>

                    <p class="product-description">
                        ${esc(P.description || "No description available.")}
                    </p>

                    <div style="margin-top:15px">

                        <span class="tag">
                            ${esc(P.category)}
                        </span>

                        <span class="tag b">
                            Condition: ${esc(P.condition)}
                        </span>

                    </div>

                    <p class="muted">
                        📍 ${esc(
                            [P.area, P.city]
                                .filter(Boolean)
                                .join(", ") || "Location on request"
                        )}
                    </p>

                </div>


                <!-- REVIEWS -->

                <div class="box">

                    <h3 style="margin-top:0">
                        Customer reviews
                    </h3>

                    <div id="reviews"></div>

                </div>

            </div>


            <!-- RIGHT SIDE -->

            <div class="product-info">

                <!-- PRODUCT INFORMATION -->

                <div class="box">

                    <span class="eyebrow">
                        RentLoop marketplace
                    </span>

                    <h1 style="margin:8px 0">
                        ${esc(P.title)}
                    </h1>

                    <div class="muted">

                        ${
                            P.ratingCount

                            ? `

                                <span class="stars">
                                    ${stars(P.ratingAvg)}
                                </span>

                                ${P.ratingAvg} / 5

                                (${P.ratingCount} reviews)

                            `

                            : "New listing · No reviews yet"
                        }

                    </div>


                    <div style="margin:18px 0">

                        <span class="price">
                            ${money(P.rentPrice)}
                        </span>

                        <span class="muted">
                            / ${esc(P.durationUnit)}
                        </span>

                        <div class="muted">
                            Original product price:
                            ${money(P.actualPrice)}
                        </div>

                    </div>


                    <hr style="
                        border:0;
                        border-top:1px solid var(--line);
                        margin:16px 0;
                    ">


                    <div class="muted">

                        📍
                        ${esc(
                            [P.area, P.city]
                                .filter(Boolean)
                                .join(", ") || "Location on request"
                        )}

                        <br><br>

                        ⏱️
                        Minimum rental:
                        ${P.minUnits} ${esc(P.durationUnit)}(s)

                        <br><br>

                        📅
                        Maximum rental:
                        ${P.maxUnits} ${esc(P.durationUnit)}(s)

                        <br><br>

                        💰
                        Refundable deposit:
                        ${money(P.deposit)}

                    </div>


                    <div style="margin-top:15px">

                        ${
                            P.busy.length

                            ? `

                                <span class="tag w">
                                    Some dates are already booked
                                </span>

                            `

                            : `

                                <span class="tag">
                                    ✓ Available for booking
                                </span>

                            `
                        }

                    </div>


                    ${
                        P.busy.length

                        ? `

                            <div class="booking-note">

                                <b>Previously booked dates</b>

                                <br>

                                ${P.busy.map((booking) => `

                                    ${fmtDate(booking.startDate)}
                                    –
                                    ${fmtDate(booking.endDate)}

                                    <br>

                                `).join("")}

                            </div>

                        `

                        : ""

                    }


                    ${
                        phone

                        ? `

                            <div class="contact-actions"
                                style="margin-top:18px">

                                <a
                                    class="btn g"
                                    href="tel:${esc(phone)}"
                                >
                                    📞 Call us
                                </a>

                                <a
                                    class="btn g"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    href="${esc(whatsappURL)}"
                                >
                                    💬 WhatsApp
                                </a>

                            </div>

                        `

                        : ""

                    }

                </div>


                <!-- BOOKING BOX -->

                <div class="box booking-box">

                    <h3 style="margin-top:0">
                        Book this item
                    </h3>

                    <p class="muted">
                        Select your dates and rental duration.
                    </p>


                    <div class="row">

                        <div>

                            <label for="start">
                                Start date
                            </label>

                            <input
                                type="date"
                                id="start"
                                min="${today}"
                                value="${today}"
                            >

                        </div>


                        <div>

                            <label for="units">
                                Number of ${esc(P.durationUnit)}s
                            </label>

                            <input
                                type="number"
                                id="units"
                                min="${P.minUnits}"
                                max="${P.maxUnits}"
                                value="${P.minUnits}"
                            >

                        </div>

                    </div>


                    <!-- PRICE BREAKDOWN -->

                    <div
                        id="qbox"
                        class="booking-note"
                        style="margin-top:16px"
                    >

                        Calculating rental amount...

                    </div>


                    <!-- PAYMENT OPTIONS -->

                    <label>
                        Choose payment method
                    </label>


                    <div class="row">

                        <label class="payment-option">

                            <input
                                type="radio"
                                name="pm"
                                value="online"
                            >

                            <span>

                                <b>Online payment</b>

                                <br>

                                <small class="muted">
                                    UPI, PhonePe, GPay, Paytm and cards
                                </small>

                            </span>

                        </label>


                        <label class="payment-option">

                            <input
                                type="radio"
                                name="pm"
                                value="cod"
                            >

                            <span>

                                <b>Cash on delivery</b>

                                <br>

                                <small class="muted">
                                    Pay at handover. Booking requires confirmation.
                                </small>

                            </span>

                        </label>

                    </div>


                    <!-- PHONE -->

                    <label for="phone">
                        Mobile number
                    </label>

                    <input
                        id="phone"
                        type="tel"
                        inputmode="numeric"
                        maxlength="14"
                        placeholder="Enter your mobile number"
                        value="${esc(currentUser?.phone || "")}"
                    >


                    <!-- BOOK BUTTON -->

                    <button
                        class="btn full"
                        id="payBtn"
                        type="button"
                        style="margin-top:18px"
                    >
                        Continue
                    </button>


                    <div
                        id="msg"
                        class="msg"
                    ></div>


                    <div class="booking-note">

                        🔒 Your refundable deposit is returned
                        after the item is returned and checked
                        according to the rental terms.

                    </div>

                </div>

            </div>

        </div>

    `;


    /* =====================================
       IMAGE THUMBNAILS
    ===================================== */

    $$(".thumbs img").forEach((thumbnail) => {

        thumbnail.addEventListener("click", () => {

            $("#big").src = thumbnail.src;

        });

    });


    /* =====================================
       REVIEWS
    ===================================== */

    renderReviews();


    /* =====================================
       QUOTE EVENTS
    ===================================== */

    $("#start").addEventListener("change", getQuote);

    $("#units").addEventListener("input", getQuote);


    /* =====================================
       PAYMENT EVENTS
    ===================================== */

    $("#payBtn").addEventListener("click", pay);


    const online = $("[name=pm][value=online]");

    const cod = $("[name=pm][value=cod]");


    // Online payment is disabled when not configured.
    online.disabled = !cfg.paymentsReady;

    if (cfg.paymentsReady) {

        online.checked = true;

    } else {

        cod.checked = true;

    }


    $$("[name=pm]").forEach((radio) => {

        radio.addEventListener("change", setBtn);

    });


    setBtn();

    getQuote();

}


/* =========================================
   CUSTOMER REVIEWS
========================================= */

function renderReviews() {

    const reviewContainer = $("#reviews");

    if (!P.reviews || !P.reviews.length) {

        reviewContainer.innerHTML = `

            <div class="empty">

                <div style="font-size:30px">
                    ⭐
                </div>

                <p>No reviews yet.</p>

                <p class="muted">
                    Be the first customer to review this item
                    after completing a rental.
                </p>

            </div>

        `;

        return;

    }


    reviewContainer.innerHTML = P.reviews.map((review) => `

        <div class="review-item">

            <div class="stars">
                ${stars(review.rating)}
            </div>

            <b>
                ${esc(review.name)}
            </b>

            <p class="muted">
                ${esc(review.comment)}
            </p>

        </div>

    `).join("");

}


/* =========================================
   GET BOOKING QUOTE
========================================= */

async function getQuote() {

    const box = $("#qbox");

    quote = null;

    const requestId = ++quoteRequest;

    const startDate = $("#start").value;

    const units = Number($("#units").value);


    if (!startDate) {

        box.textContent = "Please select a start date.";

        return;

    }


    if (
        !Number.isInteger(units) ||
        units < P.minUnits ||
        units > P.maxUnits
    ) {

        box.textContent =
            `Choose between ${P.minUnits} and ${P.maxUnits} ${P.durationUnit}(s).`;

        return;

    }


    box.textContent = "Checking availability and calculating price...";


    try {

        const result = await api(
            "/api/bookings/quote",
            {
                method: "POST",

                body: {

                    productId: P.id,

                    units: units,

                    startDate: startDate

                }

            }
        );


        // Ignore an older response if the user changed the dates.
        if (requestId !== quoteRequest) return;


        quote = result;


        box.innerHTML = `

            <div style="font-weight:800;margin-bottom:9px">
                Your rental estimate
            </div>

            <div>
                📅 ${fmtDate(result.startDate)}
                → ${fmtDate(result.endDate)}
            </div>

            <div style="margin-top:10px">
                Rental amount:
                ${money(result.rentAmount)}
            </div>

            <div>
                Refundable deposit:
                ${money(result.deposit)}
            </div>

            <hr style="
                border:0;
                border-top:1px solid #ded8ff;
                margin:12px 0;
            ">

            <div style="
                display:flex;
                justify-content:space-between;
                align-items:center;
                gap:10px;
            ">

                <b>Total amount</b>

                <strong style="
                    font-size:21px;
                    color:#6654d9;
                ">
                    ${money(result.total)}
                </strong>

            </div>


            ${
                result.available

                ? `

                    <span class="tag" style="margin-top:10px">
                        ✓ Dates available
                    </span>

                `

                : `

                    <span class="tag r" style="margin-top:10px">
                        Dates unavailable
                    </span>

                `

            }

        `;


    } catch (e) {

        if (requestId !== quoteRequest) return;

        box.textContent = e.message;

    }

}


/* =========================================
   SHOW BOOKING MESSAGES
========================================= */

function say(message, type = "error") {

    const element = $("#msg");

    element.textContent = message;

    element.className = "msg " + type;

}


/* =========================================
   PAYMENT BUTTON TEXT
========================================= */

function setBtn() {

    const button = $("#payBtn");

    if (!button) return;


    button.textContent =
        method() === "cod"

            ? "Request booking · Cash on delivery"

            : "Continue to secure payment";

}


/* =========================================
   LOAD CASHFREE SDK
========================================= */

async function loadCashfreeSDK() {

    if (window.Cashfree) {
        return;
    }

    await new Promise((resolve, reject) => {

        const script = document.createElement("script");

        script.src = "https://sdk.cashfree.com/js/v3/cashfree.js";
        script.async = true;

        script.onload = resolve;

        script.onerror = () => {
            reject(new Error("Unable to load Cashfree payment service."));
        };

        document.head.appendChild(script);

    });

}


/* =========================================
   CREATE BOOKING AND PROCESS PAYMENT
========================================= */

async function pay() {

    // Login validation
    if (!user()) {

        location.href =
            "/login.html?next=" +
            encodeURIComponent("product.html?id=" + id);

        return;

    }


    // Quote validation
    if (!quote) {

        return say(
            "Please wait until the rental amount is calculated."
        );

    }


    if (!quote.available) {

        return say(
            "These dates are unavailable. Please choose different dates."
        );

    }


    // Prevent duplicate submissions
    const button = $("#payBtn");

    button.disabled = true;

    button.textContent = "Processing your request...";


    try {

        const bookingResult = await api(
            "/api/bookings",
            {

                method: "POST",

                body: {

                    productId: P.id,

                    units: $("#units").value,

                    startDate: $("#start").value,

                    phone: $("#phone").value,

                    method: method()

                }

            }
        );

        booking = bookingResult;


        // COD flow - unchanged
        if (booking.cod) {

            location.href = "/rentals.html?cod=1";

            return;

        }


        // Validate Cashfree payment session
        if (!booking.paymentSessionId) {

            throw new Error(
                "Cashfree payment session was not created. Please try again."
            );

        }


        // Load Cashfree SDK
        await loadCashfreeSDK();


        // Initialize Cashfree
        const cashfree = Cashfree({

            mode:
                booking.cashfreeMode === "production"
                    ? "production"
                    : "sandbox"

        });


                // Store Cashfree order ID before checkout, in case Cashfree
        // does not append it to the return URL
        localStorage.setItem("cf_order_id", booking.orderId);

        // Open Cashfree checkout
        const checkoutResult = await cashfree.checkout({

            paymentSessionId: booking.paymentSessionId,

            redirectTarget: "_self"

        });

        // Cashfree SDK resolves with {error: ...} instead of rejecting on some failures
        if (checkoutResult && checkoutResult.error) {

            throw new Error(
                checkoutResult.error.message ||
                "Cashfree checkout failed. Please try again."
            );

        }

        // If checkout resolved without redirecting, it did not launch
        throw new Error(
            "Cashfree checkout did not open. Please try again."
        );

    } catch (e) {

        // Safe cleanup: cancel the pending booking if checkout did not proceed
        if (booking && booking.rentalId) {
            try {
                await api(
                    "/api/bookings/" + booking.rentalId + "/cancel",
                    { method: "POST" }
                );
            } catch (cancelErr) {
                console.error(
                    "Failed to cancel pending booking:",
                    cancelErr.message
                );
            }
        }

        console.error("Cashfree payment error:", e);

        say(
            e.message || "Payment failed. Please try again.",
            "error"
        );

        button.disabled = false;

        setBtn();

        getQuote();

    }

}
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
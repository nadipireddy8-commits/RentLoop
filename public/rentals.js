/* =========================================
   RENTLOOP - MY RENTALS
========================================= */

if (!localStorage.getItem("token")) {
    location.href = "/login.html?next=rentals.html";
}

const qp = new URLSearchParams(location.search);

if (qp.get("paid")) {
    $("#ok").textContent =
        "Payment verified! Your booking has been confirmed.";
    $("#ok").style.display = "block";
}

if (qp.get("cod")) {
    $("#ok").textContent =
        "Booking requested! We will contact you shortly. Pay cash when you receive the item.";
    $("#ok").style.display = "block";
}

const LABEL = {
    pending: ["Awaiting payment verification", "w"],
    reserved: ["Booking requested", "w"],
    active: ["Active", "b"],
    returned: ["Returned - being checked", "w"],
    closed: ["Completed", ""],
    refund_due: ["Refund in progress", "r"],
    cancelled: ["Cancelled", "r"]
};


/* =========================================
   PAYMENT METHOD LABEL
========================================= */

function paymentMethodLabel(r) {
    if (r.paymentMethod === "online") return "UPI QR";
    if (r.paymentMethod === "cod") return "Cash on Delivery";

    return r.paymentMethod || "Not specified";
}


/* =========================================
   PAYMENT STATUS
========================================= */

function paymentInformation(r) {

    if (r.paymentStatus === "paid") {
        return `<span class="tag b">Payment verified</span>`;
    }

    if (r.paymentMethod === "online") {
        return `
            <div style="margin-top:8px">
                <span class="tag w">UPI verification pending</span>

                ${
                    r.upiTransactionId
                        ? `
                            <div class="muted" style="margin-top:5px">
                                Transaction ID:
                                <b>${esc(r.upiTransactionId)}</b>
                            </div>
                            <div class="muted">
                                Your payment details have been submitted.
                                RentLoop will verify the payment manually.
                            </div>
                        `
                        : `
                            <div class="muted">
                                UPI transaction ID has not been submitted yet.
                            </div>
                        `
                }
            </div>
        `;
    }

    return `<span class="tag w">Cash payment pending</span>`;
}


/* =========================================
   LOAD BOOKINGS
========================================= */

async function load() {

    try {

        const rows = await api("/api/bookings/mine");

        $("#list").innerHTML = rows.length
            ? rows.map((r) => {

                const [txt, cls] =
                    LABEL[r.status] || [r.status, ""];

                const p = r.Product || r.product || {};
                const review = r.Review || r.review;

                return `
                    <div class="box">

                        <div class="row" style="align-items:center">

                            <img
                                src="${esc(img(p))}"
                                alt=""
                                style="
                                    max-width:90px;
                                    border-radius:10px;
                                    height:70px;
                                    object-fit:cover;
                                    flex:none;
                                "
                            >

                            <div style="flex:1">

                                <b>${esc(p.title || "Rental item")}</b>

                                <span class="tag ${cls}">
                                    ${esc(txt)}
                                </span>

                                <div class="muted">
                                    Booking RL-${r.id}
                                    · ${r.units}
                                    ${esc(unitName(r.unitType, r.units))}
                                </div>

                                <div class="muted">
                                    ${fmtDate(r.startDate)}
                                    →
                                    Return by
                                    <b>${fmtDate(r.endDate)}</b>
                                </div>

                                <div class="muted">
                                    Payment method:
                                    <b>${esc(paymentMethodLabel(r))}</b>
                                </div>

                                <div style="margin-top:6px">
                                    ${paymentInformation(r)}
                                </div>

                                <div class="muted" style="margin-top:8px">
                                    Total:
                                    <b>${money(r.total)}</b>
                                    <br>
                                    Refundable deposit:
                                    ${money(r.deposit)}
                                    ${r.depositRefunded ? " (Refunded)" : ""}
                                </div>

                            </div>
                        </div>

                        ${
                            !review &&
                            ![
                                "refund_due",
                                "reserved",
                                "pending",
                                "cancelled"
                            ].includes(r.status)
                                ? `
                                    <div style="margin-top:12px">

                                        <select
                                            data-rate="${r.id}"
                                            data-p="${p.id}"
                                            style="width:auto"
                                        >
                                            <option value="">Rate this item</option>

                                            ${[5, 4, 3, 2, 1].map((n) => `
                                                <option value="${n}">
                                                    ${"★".repeat(n)}
                                                </option>
                                            `).join("")}

                                        </select>

                                        <input
                                            data-c="${r.id}"
                                            placeholder="Write a short review (optional)"
                                            style="margin-top:6px"
                                        >
                                    </div>
                                `
                                : review
                                    ? `
                                        <div class="stars" style="margin-top:10px">
                                            ${stars(review.rating)}
                                            <span class="muted">Your rating</span>
                                        </div>
                                    `
                                    : ""
                        }

                        <div style="margin-top:14px">
                            <button
                                type="button"
                                class="btn danger"
                                data-delete-rental="${r.id}"
                            >
                                Delete Rental
                            </button>
                        </div>

                    </div>
                `;

            }).join("")

            : `
                <div class="empty">
                    No rentals yet.
                    <a href="/">Browse items</a>
                </div>
            `;

    } catch (e) {

        $("#list").innerHTML = `
            <div class="empty">${esc(e.message)}</div>
        `;
    }
}


/* =========================================
   DELETE RENTAL
========================================= */

document.addEventListener("click", async (e) => {

    const button = e.target.closest("[data-delete-rental]");

    if (!button) return;

    const rentalId = button.dataset.deleteRental;

    const confirmed = confirm(
        `Are you sure you want to delete booking RL-${rentalId}?`
    );

    if (!confirmed) return;

    try {

        button.disabled = true;
        button.textContent = "Deleting...";

        await api(`/api/bookings/${rentalId}`, {
            method: "DELETE"
        });

        toast("Rental deleted successfully!");

        await load();

    } catch (err) {

        toast(err.message);

        button.disabled = false;
        button.textContent = "Delete Rental";
    }
});


/* =========================================
   SUBMIT REVIEW
========================================= */

document.addEventListener("change", async (e) => {

    const select = e.target.closest("[data-rate]");

    if (!select || !select.value) return;

    try {

        await api(
            `/api/products/${select.dataset.p}/reviews`,
            {
                method: "POST",
                body: {
                    rentalId: select.dataset.rate,
                    rating: select.value,
                    comment: $(
                        `[data-c="${select.dataset.rate}"]`
                    ).value
                }
            }
        );

        toast("Thanks for your review!");

        load();

    } catch (err) {

        toast(err.message);
    }
});


/* =========================================
   INITIAL LOAD
========================================= */

load();
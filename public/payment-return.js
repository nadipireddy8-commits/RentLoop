/* =========================================
   RENTLOOP - CASHFREE PAYMENT VERIFICATION
========================================= */

const paymentIcon = document.getElementById("paymentIcon");
const paymentTitle = document.getElementById("paymentTitle");
const paymentMessage = document.getElementById("paymentMessage");
const paymentDetails = document.getElementById("paymentDetails");
const paymentActions = document.getElementById("paymentActions");

const params = new URLSearchParams(window.location.search);

const queryOrderId = params.get("order_id");
const storedOrderId = localStorage.getItem("cf_order_id");

// Prefer Cashfree's order ID from the URL.
// Use localStorage as a fallback.
const orderId = queryOrderId || storedOrderId || null;


/* =========================================
   DISPLAY PAYMENT STATUS
========================================= */

function showStatus(icon, title, message) {
    paymentIcon.textContent = icon;
    paymentTitle.textContent = title;
    paymentMessage.textContent = message;
}


/* =========================================
   DISPLAY BOOKING DETAILS
========================================= */

function showBookingDetails(data) {
    paymentDetails.style.display = "block";

    paymentDetails.textContent =
        `Booking ID: RL-${data.rentalId}`;
}


/* =========================================
   CLEAR VERIFIED ORDER ID
========================================= */

function clearStoredOrderId() {
    if (localStorage.getItem("cf_order_id") === orderId) {
        localStorage.removeItem("cf_order_id");
    }
}


/* =========================================
   PAYMENT ACTION BUTTONS
========================================= */

function showActions(showRetry = false) {

    paymentActions.innerHTML = `
        ${
            showRetry
                ? `
                    <button
                        class="btn full"
                        id="retryPayment"
                        type="button"
                    >
                        Check payment again
                    </button>
                `
                : ""
        }

        <a
            href="/rentals.html"
            class="btn full"
            style="margin-top:12px"
        >
            Go to My Rentals
        </a>

        <a
            href="/"
            class="btn g full"
            style="margin-top:12px"
        >
            Back to Home
        </a>
    `;

    const retryButton = document.getElementById("retryPayment");

    if (retryButton) {
        retryButton.addEventListener("click", verifyPayment);
    }
}


/* =========================================
   VERIFY CASHFREE PAYMENT
========================================= */

async function verifyPayment() {

    if (!orderId) {

        showStatus(
            "❌",
            "Invalid payment request",
            "We could not find the Cashfree order ID. Please open My Rentals to check your booking."
        );

        showActions();

        return;
    }


    // Login validation
    if (!localStorage.getItem("token")) {

        showStatus(
            "🔐",
            "Login required",
            "Please log in to verify your booking."
        );

        paymentActions.innerHTML = `
            <a
                href="/login.html?next=${encodeURIComponent(
                    "payment-return.html?order_id=" + orderId
                )}"
                class="btn full"
            >
                Login to continue
            </a>

            <a
                href="/rentals.html"
                class="btn g full"
                style="margin-top:12px"
            >
                Go to My Rentals
            </a>
        `;

        return;
    }


    // Loading status
    showStatus(
        "⏳",
        "Verifying your payment...",
        "Please wait while RentLoop checks your payment with Cashfree."
    );

    paymentDetails.style.display = "none";
    paymentActions.innerHTML = "";


    try {

        const result = await api(
            "/api/bookings/verify",
            {
                method: "POST",

                body: {
                    order_id: orderId
                }
            }
        );


        // Successful payment
        if (
            result.paymentStatus === "paid" &&
            result.status === "active"
        ) {

            clearStoredOrderId();

            showStatus(
                "✅",
                "Payment successful!",
                "Your payment has been verified. Your RentLoop booking is confirmed."
            );

            showBookingDetails(result);

            showActions();

            return;
        }


        // Payment received but booking requires refund
        if (
            result.paymentStatus === "paid" &&
            result.status === "refund_due"
        ) {

            clearStoredOrderId();

            showStatus(
                "⚠️",
                "Payment received - booking needs attention",
                "Your payment was received, but the requested dates are no longer available. Please contact RentLoop regarding your refund."
            );

            showBookingDetails(result);

            showActions();

            return;
        }


        // Payment still pending
        showStatus(
            "⏳",
            "Payment confirmation pending",
            "Cashfree has not confirmed your payment yet. If you completed the payment, please check again shortly."
        );

        showBookingDetails(result);

        showActions(true);

    } catch (error) {

        console.error(
            "Payment verification error:",
            error
        );

        showStatus(
            "⚠️",
            "Unable to verify payment",
            error.message ||
            "We could not verify your payment right now. Please try again."
        );

        showActions(true);
    }
}


/* =========================================
   START VERIFICATION
========================================= */

document.addEventListener(
    "DOMContentLoaded",
    verifyPayment
);
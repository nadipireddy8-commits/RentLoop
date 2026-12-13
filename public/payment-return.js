/* =========================================
   RENTLOOP - CASHFREE PAYMENT VERIFICATION
========================================= */

const paymentIcon = document.getElementById("paymentIcon");
const paymentTitle = document.getElementById("paymentTitle");
const paymentMessage = document.getElementById("paymentMessage");
const paymentDetails = document.getElementById("paymentDetails");
const paymentActions = document.getElementById("paymentActions");

const params = new URLSearchParams(window.location.search);
let orderId = params.get("order_id");

// Fall back to the Cashfree order ID stored before checkout was launched
if (!orderId) {
  orderId = localStorage.getItem("cf_order_id");
  if (orderId) {
    localStorage.removeItem("cf_order_id");
  }
}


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

    // Check whether order ID exists
    if (!orderId) {

        showStatus(
            "❌",
            "Invalid payment request",
            "We could not find the Cashfree order ID. Please check My Rentals or contact RentLoop."
        );

        showActions();

        return;

    }


    // Check login session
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
        `;

        return;

    }


    // Show loading status
    showStatus(
        "⏳",
        "Verifying your payment...",
        "Please wait while RentLoop checks your payment with Cashfree."
    );

    paymentDetails.style.display = "none";

    paymentActions.innerHTML = "";


    try {

        // Ask backend to verify payment with Cashfree
        const result = await api(
            "/api/bookings/verify",
            {
                method: "POST",

                body: {
                    order_id: orderId
                }
            }
        );


        // Payment successfully verified
        if (
            result.paymentStatus === "paid" &&
            result.status === "active"
        ) {

            showStatus(
                "✅",
                "Payment successful!",
                "Your payment has been verified. Your RentLoop booking is confirmed."
            );

            showBookingDetails(result);

            showActions();

            return;

        }


        // Payment received but booking needs refund
        if (
            result.paymentStatus === "paid" &&
            result.status === "refund_due"
        ) {

            showStatus(
                "⚠️",
                "Payment received - booking needs attention",
                "Your payment was received, but the requested dates are no longer available. Please contact RentLoop regarding your refund."
            );

            showBookingDetails(result);

            showActions();

            return;

        }


        // Payment is not yet confirmed
        showStatus(
            "⏳",
            "Payment confirmation pending",
            "Cashfree has not confirmed your payment yet. If you completed the payment, please check again shortly."
        );

        showBookingDetails(result);

        showActions(true);


    } catch (error) {

        console.error("Payment verification error:", error);

        showStatus(
            "⚠️",
            "Unable to verify payment",
            error.message || "We could not verify your payment right now. Please try again."
        );

        showActions(true);

    }

}


/* =========================================
   START VERIFICATION
========================================= */

document.addEventListener("DOMContentLoaded", () => {

    verifyPayment();

});
/* =========================================
   RENTLOOP - MANUAL UPI PAYMENT STATUS
========================================= */

document.addEventListener("DOMContentLoaded", () => {

    const title = document.getElementById("paymentTitle");

    const message = document.getElementById("paymentMessage");

    const link = document.getElementById("continueLink");

    if (title) {
        title.textContent = "UPI payment verification";
    }

    if (message) {

        message.textContent =
            "UPI payments are verified manually by RentLoop. " +
            "Please check My Rentals to see your booking status.";

    }

    if (link) {
        link.hidden = false;
    }

});
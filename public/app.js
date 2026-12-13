/* =========================================
   RENTLOOP - SHARED APPLICATION FUNCTIONS
========================================= */

// DOM helpers
const $ = (selector, root = document) =>
    root.querySelector(selector);

const $$ = (selector, root = document) =>
    [...root.querySelectorAll(selector)];

// Escape HTML to prevent script injection
const esc = (value) =>
    String(value ?? "").replace(/[&<>"']/g, (char) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    }[char]));

// Currency formatting
const money = (amount) =>
    "₹" + Number(amount || 0).toLocaleString("en-IN");

// Rating stars
const stars = (value) => {
    const rating = Math.max(0, Math.min(5, Math.round(value || 0)));

    return "★".repeat(rating) + "☆".repeat(5 - rating);
};

// Product image
const img = (product) =>
    (product.images && product.images[0]) || "/placeholder.svg";

// Date formatting
const fmtDate = (date) =>
    new Date(date + "T00:00:00Z").toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC"
    });

// Current logged-in user
const user = () => {
    try {
        return JSON.parse(localStorage.getItem("user"));
    } catch {
        return null;
    }
};

// Rental duration name
const unitName = (unit, number) =>
    unit + (number > 1 ? "s" : "");


/* =========================================
   IMAGE FALLBACK
========================================= */

document.addEventListener("error", (event) => {

    const target = event.target;

    if (
        target.tagName === "IMG" &&
        !target.dataset.f
    ) {
        target.dataset.f = "1";
        target.src = "/placeholder.svg";
    }

}, true);


/* =========================================
   TOAST NOTIFICATIONS
========================================= */

function toast(message) {

    let element = $("#toast");

    if (!element) {

        element = document.createElement("div");

        element.id = "toast";

        document.body.appendChild(element);
    }

    element.textContent = message;

    element.style.display = "block";

    clearTimeout(element.hideTimer);

    element.hideTimer = setTimeout(() => {

        element.style.display = "none";

    }, 3500);
}


/* =========================================
   API REQUEST FUNCTION
========================================= */

async function api(path, {
    method = "GET",
    body
} = {}) {

    const token = localStorage.getItem("token");

    let response;

    try {

        response = await fetch(path, {

            method,

            headers: {

                "Content-Type": "application/json",

                ...(token
                    ? { Authorization: "Bearer " + token }
                    : {})

            },

            body: body
                ? JSON.stringify(body)
                : undefined

        });

    } catch {

        throw new Error(
            "Cannot reach the server. Check your internet connection."
        );
    }

    const data = await response.json().catch(() => ({}));

    if (response.status === 401 && token) {

        localStorage.removeItem("token");

        localStorage.removeItem("user");

    }

    if (!response.ok) {

        const error = new Error(
            data.message || "Something went wrong."
        );

        error.status = response.status;

        throw error;
    }

    return data;
}


/* =========================================
   LOGIN SESSION
========================================= */

function saveSession(data) {

    localStorage.setItem("token", data.token);

    localStorage.setItem(
        "user",
        JSON.stringify(data.user)
    );

    const next = new URLSearchParams(
        location.search
    ).get("next");

    const validNext =
        next &&
        /^[a-z0-9_-]+\.html(\?[\w=&-]*)?$/i.test(next);

    location.href = validNext
        ? next
        : (
            data.user.role === "admin"
                ? "/admin.html"
                : "/"
        );
}


/* =========================================
   LOGOUT
========================================= */

function logout() {

    localStorage.removeItem("token");

    localStorage.removeItem("user");

    location.href = "/";
}


/* =========================================
   ACTIVE PAGE DETECTION
========================================= */

function setActiveNavigation() {

    const currentPage =
        location.pathname.replace(/\/+$/, "") || "/";

    const links = $$("#main-nav a");

    links.forEach((link) => {

        const linkPage =
            new URL(link.href).pathname.replace(/\/+$/, "") || "/";

        if (linkPage === currentPage) {

            link.classList.add("active");

            link.setAttribute("aria-current", "page");

        } else {

            link.classList.remove("active");

            link.removeAttribute("aria-current");
        }

    });
}


/* =========================================
   MOBILE NAVIGATION
========================================= */

function closeNavigation() {

    const menu = $("#main-nav");

    const toggle = $(".nav-toggle");

    if (!menu || !toggle) return;

    menu.classList.remove("open");

    toggle.setAttribute("aria-expanded", "false");

    toggle.setAttribute(
        "aria-label",
        "Open navigation"
    );

    toggle.textContent = "☰";
}


function openNavigation() {

    const menu = $("#main-nav");

    const toggle = $(".nav-toggle");

    if (!menu || !toggle) return;

    menu.classList.add("open");

    toggle.setAttribute("aria-expanded", "true");

    toggle.setAttribute(
        "aria-label",
        "Close navigation"
    );

    toggle.textContent = "×";
}


function setupMobileNavigation() {

    const toggle = $(".nav-toggle");

    const menu = $("#main-nav");

    if (!toggle || !menu) return;

    // Toggle menu
    toggle.addEventListener("click", () => {

        const isOpen =
            menu.classList.contains("open");

        if (isOpen) {

            closeNavigation();

        } else {

            openNavigation();
        }

    });

    // Close after clicking a navigation link
    menu.addEventListener("click", (event) => {

        if (event.target.closest("a")) {

            closeNavigation();
        }

    });

    // Close when clicking outside the header
    document.addEventListener("click", (event) => {

        if (!event.target.closest("header")) {

            closeNavigation();
        }

    });

    // Close using Escape key
    document.addEventListener("keydown", (event) => {

        if (event.key === "Escape") {

            closeNavigation();
        }

    });

    // Close when switching to desktop screen
    window.addEventListener("resize", () => {

        if (window.innerWidth > 760) {

            closeNavigation();
        }

    });

}


/* =========================================
   COMMON NAVIGATION BAR
========================================= */

function nav() {

    const navContainer = $("#nav");

    if (!navContainer) return;

    const currentUser = user();

    navContainer.innerHTML = `

        <header>

            <div class="wrap">

                <a
                    class="brand"
                    href="/"
                    aria-label="RentLoop home"
                >
                    RentLoop
                </a>


                <button
                    class="nav-toggle"
                    type="button"
                    aria-label="Open navigation"
                    aria-expanded="false"
                    aria-controls="main-nav"
                >
                    ☰
                </button>


                <nav id="main-nav">

                    <a href="/">
                        Browse items
                    </a>

                    <a href="/lend.html">
                        Rent out an item
                    </a>

                    ${
                        currentUser

                        ? `

                            <a href="/rentals.html">
                                My rentals
                            </a>

                            <a href="#" id="lo">
                                Logout
                            </a>

                        `

                        : `

                            <a href="/login.html">
                                Login
                            </a>

                            <a
                                class="btn sm"
                                href="/register.html"
                            >
                                Create account
                            </a>

                        `
                    }

                </nav>

            </div>

        </header>

    `;


    // Logout event
    const logoutLink = $("#lo");

    if (logoutLink) {

        logoutLink.addEventListener("click", (event) => {

            event.preventDefault();

            logout();

        });

    }


    // Mobile navigation
    setupMobileNavigation();


    // Active page highlighting
    setActiveNavigation();

}


/* =========================================
   INITIALIZE APPLICATION
========================================= */

document.addEventListener("DOMContentLoaded", () => {

    nav();

});
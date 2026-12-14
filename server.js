// RentLoop server: website + API in one app
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const compression = require("compression");
const { rateLimit } = require("express-rate-limit");

const { sequelize } = require("./models");
const bookings = require("./routes/bookings");

const isProd = process.env.NODE_ENV === "production";

if (!process.env.JWT_SECRET || (isProd && process.env.JWT_SECRET.length < 32)) {
    console.error("Set JWT_SECRET in .env (32+ random characters in production)");
    process.exit(1);
}

const app = express();

app.set("trust proxy", 1);
app.use(compression());

/* SECURITY HEADERS */

app.use(helmet({
    crossOriginOpenerPolicy: {
        policy: "same-origin-allow-popups"
    },

    contentSecurityPolicy: {
        directives: {
            defaultSrc: ["'self'"],

            scriptSrc: [
                "'self'",
                "https://accounts.google.com"
            ],

            frameSrc: [
                "https://accounts.google.com"
            ],

            connectSrc: [
                "'self'",
                "https://accounts.google.com"
            ],

            imgSrc: [
                "'self'",
                "data:",
                "https:"
            ],

            styleSrc: [
                "'self'",
                "'unsafe-inline'",
                "https://accounts.google.com"
            ],

            objectSrc: ["'none'"],
            frameAncestors: ["'self'"],
            baseUri: ["'self'"],

            upgradeInsecureRequests: isProd ? [] : null
        }
    }
}));

app.use(cors({
    origin: process.env.CLIENT_URL || false
}));

app.use(express.json({
    limit: "12mb"
}));

/* RATE LIMITS */

const limit = (windowMs, max, message) =>
    rateLimit({
        windowMs,
        max,
        standardHeaders: true,
        legacyHeaders: false,
        message: { message }
    });

app.use(
    "/api/auth/login",
    limit(15 * 60e3, 20, "Too many attempts. Try again in 15 minutes.")
);

app.use(
    "/api/auth/register",
    limit(60 * 60e3, 15, "Too many sign-ups. Try again later.")
);

app.use(
    "/api/auth/google",
    limit(15 * 60e3, 40, "Too many attempts. Try again later.")
);

app.post(
    "/api/bookings",
    limit(10 * 60e3, 20, "Too many booking attempts. Please wait a few minutes.")
);

app.post(
    "/api/leads",
    limit(60 * 60e3, 6, "Too many requests. Please call us directly.")
);

app.use(
    "/api",
    limit(60e3, 300, "Too many requests. Slow down a little.")
);

/* PUBLIC CONFIGURATION */

app.get("/api/config", (req, res) => {
    res.json({
        googleClientId: process.env.GOOGLE_CLIENT_ID || "",
        contactPhone: process.env.CONTACT_PHONE || "",

        upiId: "6305077389@ptaxis",
        upiQrUrl: "/images/rentloop-upi-qr.png",

        upiEnabled: true
    });
});

/* API ROUTES */

app.use("/api/auth", require("./routes/auth"));

app.use("/api/products", require("./routes/products"));

app.use("/api/bookings", bookings.router);

app.use("/api/admin", require("./routes/admin"));

app.use("/api/leads", require("./routes/leads"));

/* HEALTH CHECK */

app.get("/health", (req, res) => {
    res.send("ok");
});

/* API NOT FOUND */

app.use("/api", (req, res) => {
    res.status(404).json({
        message: "Not found"
    });
});

/* STATIC WEBSITE */

app.use(express.static("public", {
    maxAge: isProd ? "1h" : 0
}));

/* ERROR HANDLER */

app.use((err, req, res, next) => {
    if (err.status) {
        return res.status(err.status).json({
            message: err.message
        });
    }

    if (err.type === "entity.parse.failed") {
        return res.status(400).json({
            message: "Bad request"
        });
    }

    console.error(err);

    res.status(500).json({
        message: "Something went wrong. Please try again."
    });
});

/* START SERVER */

const PORT = process.env.PORT || 3000;

sequelize.sync()
    .then(() => {

        setInterval(() => {
            bookings.expireHolds().catch((e) => {
                console.error("Hold expiry error:", e.message);
            });
        }, 60e3);

        const server = app.listen(PORT, () => {
            console.log(`RentLoop running on port ${PORT}`);
        });

        process.on("SIGTERM", () => {
            server.close(() => process.exit(0));
        });

    })
    .catch((e) => {
        console.error("Database error:", e.message);
        process.exit(1);
    });

module.exports = app;
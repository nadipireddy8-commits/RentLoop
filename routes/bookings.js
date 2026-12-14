const router = require("express").Router();
const { Op } = require("sequelize");

const {
    sequelize,
    Product,
    Rental,
    User,
    Review
} = require("../models");

const {
    HttpError,
    wrap,
    auth,
    admin,
    cleanPhone
} = require("../middleware");

const notify = require("../notify");


// =========================================
// CONFIGURATION
// =========================================

const UNIT_DAYS = {
    day: 1,
    week: 7,
    month: 30
};

const HOLD_MINUTES = 10;
const UPI_HOLD_HOURS = 24;
const COD_HOLD_HOURS = 24;

const UPI_ID = "6305077389@ptaxis";
const UPI_QR_URL = "/images/rentloop-upi-qr.jpeg";


// =========================================
// DATE HELPERS
// =========================================

function today() {
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).formatToParts(new Date());

    const values = {};

    parts.forEach(part => {
        values[part.type] = part.value;
    });

    return new Date(Date.UTC(
        Number(values.year),
        Number(values.month) - 1,
        Number(values.day)
    ));
}

function addDays(date, days) {
    const result = new Date(date);
    result.setUTCDate(result.getUTCDate() + days);
    return result;
}

function addMinutes(date, minutes) {
    return new Date(date.getTime() + minutes * 60000);
}

function addHours(date, hours) {
    return new Date(date.getTime() + hours * 60 * 60000);
}

function formatDate(date) {
    return date.toISOString().slice(0, 10);
}


// =========================================
// PRODUCT VALIDATION
// =========================================

async function getProduct(productId) {
    const product = await Product.findByPk(productId);

    if (!product) {
        throw new HttpError(404, "Product not found.");
    }

    if (
        product.status &&
        String(product.status).toLowerCase() !== "available"
    ) {
        throw new HttpError(400, "This product is not available.");
    }

    return product;
}


// =========================================
// BOOKING CONFLICT CHECK
// =========================================

function busyWhere(productId, startDate, endDate) {
    return {
        productId,

        status: {
            [Op.in]: ["pending", "reserved", "active"]
        },

        holdExpires: {
            [Op.or]: [
                { [Op.gte]: new Date() },
                { [Op.is]: null }
            ]
        },

        startDate: {
            [Op.lte]: endDate
        },

        endDate: {
            [Op.gte]: startDate
        }
    };
}


// =========================================
// PRICE CALCULATION
// =========================================

function calculatePrice(product, units, startDate) {
    const unitType = product.durationUnit || "day";
    const daysPerUnit = UNIT_DAYS[unitType];

    if (!daysPerUnit) {
        throw new HttpError(400, "Invalid rental duration.");
    }

    units = Number(units);

    if (!Number.isInteger(units) || units < 1) {
        throw new HttpError(400, "Enter a valid rental duration.");
    }

    const minUnits = Number(product.minUnits || 1);
    const maxUnits = Number(product.maxUnits || 30);

    if (units < minUnits) {
        throw new HttpError(
            400,
            `Minimum rental duration is ${minUnits} ${unitType}(s).`
        );
    }

    if (units > maxUnits) {
        throw new HttpError(
            400,
            `Maximum rental duration is ${maxUnits} ${unitType}(s).`
        );
    }

    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(
        String(startDate)
    );

    if (!match) {
        throw new HttpError(400, "Invalid start date.");
    }

    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);

    const start = new Date(Date.UTC(year, month - 1, day));

    if (
        start.getUTCFullYear() !== year ||
        start.getUTCMonth() !== month - 1 ||
        start.getUTCDate() !== day
    ) {
        throw new HttpError(400, "Invalid start date.");
    }

    const currentDate = today();
    const lastAllowedDate = addDays(currentDate, 60);

    if (start < currentDate || start > lastAllowedDate) {
        throw new HttpError(
            400,
            "Select a start date within the next 60 days."
        );
    }

    const totalDays = units * daysPerUnit;
    const end = addDays(start, totalDays - 1);

    const rentPerUnit = Number(product.rentPrice);
    const deposit = Number(product.deposit || 0);

    if (!Number.isFinite(rentPerUnit) || rentPerUnit < 0) {
        throw new HttpError(400, "Invalid rental price for this product.");
    }

    if (!Number.isFinite(deposit) || deposit < 0) {
        throw new HttpError(400, "Invalid refundable deposit.");
    }

    const rentAmount = rentPerUnit * units;
    const total = rentAmount + deposit;

    const commissionPct = Number(product.commissionPct ?? 10);
    const commissionAmount = rentAmount * commissionPct / 100;
    const ownerPayout = rentAmount - commissionAmount;

    return {
        units,
        unitType,
        startDate: formatDate(start),
        endDate: formatDate(end),
        rentAmount,
        deposit,
        total,
        commissionPct,
        commissionAmount,
        ownerPayout
    };
}


// =========================================
// GET BOOKING QUOTE
// POST /api/bookings/quote
// =========================================

router.post(
    "/quote",
    wrap(async (req, res) => {
        const {
            productId,
            units,
            startDate
        } = req.body;

        if (!productId || !startDate) {
            throw new HttpError(
                400,
                "Product and start date are required."
            );
        }

        const product = await getProduct(productId);

        const quote = calculatePrice(product, units, startDate);

        const conflictingBooking = await Rental.findOne({
            where: busyWhere(
                product.id,
                quote.startDate,
                quote.endDate
            )
        });

        res.json({
            available: !conflictingBooking,
            quote
        });
    })
);


// =========================================
// CREATE BOOKING
// POST /api/bookings
// =========================================

router.post(
    "/",
    auth,
    wrap(async (req, res) => {
        const {
            productId,
            units,
            startDate,
            paymentMethod,
            phone
        } = req.body;

        if (!productId || !startDate) {
            throw new HttpError(
                400,
                "Product and start date are required."
            );
        }

        if (!["online", "cod"].includes(paymentMethod)) {
            throw new HttpError(400, "Select a valid payment method.");
        }

        const product = await getProduct(productId);

        const cleanedPhone = cleanPhone(phone || "");

        if (!cleanedPhone) {
            throw new HttpError(400, "Enter a valid phone number.");
        }

        const quote = calculatePrice(product, units, startDate);

        const currentUser = await User.findByPk(req.user.id);

        if (!currentUser) {
            throw new HttpError(404, "User not found.");
        }

        const pendingCount = await Rental.count({
            where: {
                userId: req.user.id,
                status: {
                    [Op.in]: ["pending", "reserved"]
                },
                holdExpires: {
                    [Op.gte]: new Date()
                }
            }
        });

        if (pendingCount >= 3) {
            throw new HttpError(
                400,
                "You already have 3 active booking requests."
            );
        }

        if (currentUser.phone !== cleanedPhone) {
            currentUser.phone = cleanedPhone;
            await currentUser.save();
        }

        const rental = await sequelize.transaction(
            async transaction => {
                await Product.findByPk(product.id, {
                    transaction,
                    lock: transaction.LOCK.UPDATE
                });

                const conflict = await Rental.findOne({
                    where: busyWhere(
                        product.id,
                        quote.startDate,
                        quote.endDate
                    ),
                    transaction
                });

                if (conflict) {
                    throw new HttpError(
                        409,
                        "These dates are no longer available. Please select other dates."
                    );
                }

                const now = new Date();
                const isCOD = paymentMethod === "cod";

                const holdExpires = isCOD
                    ? addHours(now, COD_HOLD_HOURS)
                    : addMinutes(now, HOLD_MINUTES);

                return Rental.create({
                    userId: currentUser.id,
                    productId: product.id,

                    ...quote,

                    paymentMethod,
                    paymentStatus: "unpaid",

                    status: isCOD ? "reserved" : "pending",

                    holdExpires
                }, {
                    transaction
                });
            }
        );

        if (paymentMethod === "cod") {
            try {
                await notify.bookingRequested(rental);
            } catch (error) {
                console.error("COD booking notification failed:", error);
            }

            return res.status(201).json({
                success: true,
                message: "Booking request created successfully.",
                rentalId: rental.id,
                total: rental.total,
                paymentMethod: "cod",
                status: rental.status
            });
        }

        const amount = Number(rental.total).toFixed(2);

        const upiLink =
            `upi://pay?pa=${encodeURIComponent(UPI_ID)}` +
            `&pn=${encodeURIComponent("RentLoop")}` +
            `&am=${encodeURIComponent(amount)}` +
            `&cu=INR` +
            `&tn=${encodeURIComponent(`RentLoop Booking RL-${rental.id}`)}`;

        return res.status(201).json({
            success: true,
            message: "Booking created. Complete your UPI payment.",
            rentalId: rental.id,
            total: rental.total,
            paymentMethod: "online",
            status: rental.status,
            upiId: UPI_ID,
            upiQrUrl: UPI_QR_URL,
            upiLink,
            holdMinutes: HOLD_MINUTES
        });
    })
);


// =========================================
// SUBMIT UPI TRANSACTION ID
// POST /api/bookings/:id/upi
// =========================================

router.post(
    "/:id/upi",
    auth,
    wrap(async (req, res) => {
        const transactionId = String(
            req.body.transactionId || ""
        ).trim();

        if (
            transactionId.length < 6 ||
            transactionId.length > 100
        ) {
            throw new HttpError(
                400,
                "Enter a valid UPI transaction ID."
            );
        }

        const rental = await Rental.findOne({
            where: {
                id: req.params.id,
                userId: req.user.id
            }
        });

        if (!rental) {
            throw new HttpError(404, "Booking not found.");
        }

        if (rental.paymentMethod !== "online") {
            throw new HttpError(
                400,
                "This booking does not use UPI payment."
            );
        }

        if (rental.paymentStatus === "paid") {
            throw new HttpError(
                400,
                "This booking is already marked as paid."
            );
        }

        if (rental.status !== "pending") {
            throw new HttpError(
                400,
                "This booking is no longer awaiting UPI payment."
            );
        }

        rental.upiTransactionId = transactionId;
        rental.holdExpires = addHours(new Date(), UPI_HOLD_HOURS);

        await rental.save();

        res.json({
            success: true,
            message: "Transaction ID submitted. Your payment will be verified by the admin.",
            rentalId: rental.id,
            paymentStatus: rental.paymentStatus,
            status: rental.status
        });
    })
);


// =========================================
// CUSTOMER BOOKINGS
// GET /api/bookings/mine
// =========================================

router.get(
    "/mine",
    auth,
    wrap(async (req, res) => {
        const rentals = await Rental.findAll({
            where: {
                userId: req.user.id
            },
            include: [
                {
                    model: Product
                },
                {
                    model: Review,
                    required: false
                }
            ],
            order: [
                ["createdAt", "DESC"]
            ]
        });

        res.json(rentals);
    })
);

// =========================================
// CUSTOMER: DELETE OWN BOOKING
// DELETE /api/bookings/:id
// =========================================

router.delete(
    "/:id",
    auth,
    wrap(async (req, res) => {

        const rental = await Rental.findOne({
            where: {
                id: req.params.id,
                userId: req.user.id
            }
        });

        if (!rental) {
            throw new HttpError(404, "Booking not found.");
        }

        // Protect payment history
        if (
            rental.paymentStatus === "paid" ||
            rental.paidAt ||
            rental.upiTransactionId
        ) {
            throw new HttpError(
                400,
                "Cannot delete a booking with payment history."
            );
        }

        // Only inactive bookings can be deleted
        if (
            !["pending", "reserved", "cancelled", "expired"].includes(
                rental.status
            )
        ) {
            throw new HttpError(
                400,
                "Only pending, reserved, cancelled or expired bookings can be deleted."
            );
        }

        // Protect review history
        const review = await Review.findOne({
            where: {
                RentalId: rental.id
            }
        });

        if (review) {
            throw new HttpError(
                400,
                "Cannot delete a booking with review history."
            );
        }

        await rental.destroy();

        res.json({
            success: true,
            message: "Booking deleted successfully."
        });

    })
);

// =========================================
// ADMIN: ALL BOOKINGS
// GET /api/bookings/admin/all
// =========================================

router.get(
    "/admin/all",
    auth,
    admin,
    wrap(async (req, res) => {
        const rentals = await Rental.findAll({
            include: [
                {
                    model: Product
                },
                {
                    model: User,
                    attributes: [
                        "id",
                        "name",
                        "email",
                        "phone"
                    ]
                }
            ],
            order: [
                ["createdAt", "DESC"]
            ]
        });

        res.json(rentals);
    })
);


// =========================================
// ADMIN: UPDATE BOOKING
// PUT /api/bookings/admin/:id
// =========================================

router.put(
    "/admin/:id",
    auth,
    admin,
    wrap(async (req, res) => {
        const rental = await Rental.findByPk(req.params.id);

        if (!rental) {
            throw new HttpError(404, "Booking not found.");
        }

        const {
            status,
            paymentStatus,
            damageNote,
            depositRefunded
        } = req.body;

        if (damageNote !== undefined) {
            rental.damageNote = String(damageNote).slice(0, 500);
        }

        if (depositRefunded !== undefined) {
            rental.depositRefunded = Boolean(depositRefunded);
        }

        // PAYMENT VERIFICATION
        if (paymentStatus !== undefined) {
            if (!["paid", "unpaid"].includes(paymentStatus)) {
                throw new HttpError(400, "Invalid payment status.");
            }

            if (paymentStatus === "paid") {

                // UPI PAYMENT
                if (rental.paymentMethod === "online") {
                    if (!rental.upiTransactionId) {
                        throw new HttpError(
                            400,
                            "Customer has not submitted a UPI transaction ID."
                        );
                    }

                    if (rental.paymentStatus !== "paid") {
                        rental.paymentStatus = "paid";
                        rental.paidAt = new Date();

                        const conflict = await Rental.findOne({
                            where: {
                                ...busyWhere(
                                    rental.productId,
                                    rental.startDate,
                                    rental.endDate
                                ),
                                id: {
                                    [Op.ne]: rental.id
                                }
                            }
                        });

                        if (conflict) {
                            rental.status = "refund_due";
                        } else if (rental.status === "pending") {
                            rental.status = "active";
                            rental.holdExpires = null;
                        }
                    }
                }

                // COD PAYMENT
                else {
                    if (
                        rental.paymentMethod === "cod" &&
                        !["active", "returned", "closed"].includes(
                            rental.status
                        )
                    ) {
                        throw new HttpError(
                            400,
                            "Confirm the COD booking before marking cash as collected."
                        );
                    }

                    rental.paymentStatus = "paid";
                    rental.paidAt = new Date();
                }
            } else {
                rental.paymentStatus = "unpaid";
                rental.paidAt = null;
            }
        }

        // BOOKING STATUS UPDATES
        if (status !== undefined) {
            const allowedStatuses = [
                "pending",
                "reserved",
                "active",
                "returned",
                "closed",
                "cancelled",
                "expired",
                "refund_due"
            ];

            if (!allowedStatuses.includes(status)) {
                throw new HttpError(400, "Invalid booking status.");
            }

            if (
                rental.paymentMethod === "online" &&
                status === "active" &&
                rental.paymentStatus !== "paid"
            ) {
                throw new HttpError(
                    400,
                    "Verify the UPI payment before activating this booking."
                );
            }

            if (
                rental.paymentMethod === "online" &&
                status === "active" &&
                !rental.upiTransactionId
            ) {
                throw new HttpError(
                    400,
                    "A UPI transaction ID is required."
                );
            }

            if (
                rental.paymentMethod === "cod" &&
                status === "active" &&
                rental.status === "reserved"
            ) {
                rental.status = "active";
                rental.holdExpires = null;
            } else {
                rental.status = status;
            }

            if (
                ["returned", "closed", "cancelled", "expired"].includes(status)
            ) {
                rental.holdExpires = null;
            }
        }

        await rental.save();

        if (rental.status === "active") {
            try {
                await notify.bookingConfirmed(rental);
            } catch (error) {
                console.error(
                    "Booking confirmation notification failed:",
                    error
                );
            }
        }

        res.json({
            success: true,
            message: "Booking updated successfully.",
            rental
        });
    })
);


// =========================================
// ADMIN: DELETE BOOKING
// DELETE /api/bookings/admin/:id
// =========================================

router.delete(
    "/admin/:id",
    auth,
    admin,
    wrap(async (req, res) => {
        const rental = await Rental.findByPk(req.params.id);

        if (!rental) {
            throw new HttpError(404, "Booking not found.");
        }

        // Protect payment history
        if (
            rental.paymentStatus === "paid" ||
            rental.paidAt ||
            rental.upiTransactionId
        ) {
            throw new HttpError(
                400,
                "Cannot delete a booking with payment history."
            );
        }

        // Only inactive bookings can be deleted
        if (
            !["pending", "reserved", "cancelled", "expired"].includes(
                rental.status
            )
        ) {
            throw new HttpError(
                400,
                "Only pending, reserved, cancelled or expired bookings can be deleted."
            );
        }

        // Protect bookings that have reviews
        const review = await Review.findOne({
            where: {
                RentalId: rental.id
            }
        });

        if (review) {
            throw new HttpError(
                400,
                "Cannot delete a booking with review history."
            );
        }

        await rental.destroy();

        res.json({
            success: true,
            message: "Booking deleted successfully."
        });
    })
);


// =========================================
// RELEASE EXPIRED BOOKING HOLDS
// =========================================

async function expireHolds() {
    const now = new Date();

    try {
        const expiredRentals = await Rental.findAll({
            where: {
                status: {
                    [Op.in]: ["pending", "reserved"]
                },
                holdExpires: {
                    [Op.lt]: now
                }
            }
        });

        for (const rental of expiredRentals) {
            if (
                rental.paymentMethod === "online" &&
                rental.upiTransactionId
            ) {
                const verificationDeadline = addHours(
                    rental.updatedAt || rental.createdAt,
                    UPI_HOLD_HOURS
                );

                if (verificationDeadline > now) {
                    continue;
                }
            }

            rental.status = "expired";
            rental.holdExpires = null;

            await rental.save();
        }
    } catch (error) {
        console.error("Booking hold expiry error:", error);
    }
}


// =========================================
// EXPORTS
// =========================================

module.exports = {
    router,
    expireHolds
};
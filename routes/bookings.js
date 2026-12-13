// Booking + payment (Cashfree)
// Includes customer booking and admin booking management.

const router = require("express").Router();
const crypto = require("crypto");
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

const UNIT_DAYS = {
  day: 1,
  week: 7,
  month: 30
};

const HOLD_MINUTES = 10;
const COD_HOLD_HOURS = 24;

const today = () =>
  new Date(Date.now() + 5.5 * 3600e3)
    .toISOString()
    .slice(0, 10);

const addDays = (s, n) =>
  new Date(
    new Date(s + "T00:00:00Z").getTime() + n * 864e5
  )
    .toISOString()
    .slice(0, 10);

// Dates already booked or held
const busyWhere = (productId, start, end) => ({
  ProductId: productId,
  startDate: { [Op.lte]: end },
  endDate: { [Op.gte]: start },

  [Op.or]: [
    { status: "active" },
    {
      status: {
        [Op.in]: ["pending", "reserved"]
      },
      holdExpires: { [Op.gt]: new Date() }
    }
  ]
});

// Calculate booking price on the server
function price(product, units, startDate) {
  units = Math.floor(Number(units));

  if (
    !(units >= product.minUnits && units <= product.maxUnits)
  ) {
    throw new HttpError(
      400,
      `Choose between ${product.minUnits} and ${product.maxUnits} ${product.durationUnit}s`
    );
  }

  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(startDate || "") ||
    startDate < today() ||
    startDate > addDays(today(), 60)
  ) {
    throw new HttpError(
      400,
      "Pick a start date within the next 60 days"
    );
  }

  const endDate = addDays(
    startDate,
    units * UNIT_DAYS[product.durationUnit]
  );

  const rentAmount = Math.round(
    product.rentPrice * units
  );

  const commissionAmount = Math.round(
    (rentAmount * product.commissionPct) / 100
  );

  return {
    units,
    startDate,
    endDate,
    rentAmount,
    deposit: product.deposit,
    total: rentAmount + product.deposit,
    commissionPct: product.commissionPct,
    commissionAmount,
    ownerPayout: rentAmount - commissionAmount
  };
}

// Price quote
router.post("/quote", wrap(async (req, res) => {
  const p = await Product.findOne({
    where: {
      id: req.body.productId,
      status: "available"
    }
  });

  if (!p) {
    throw new HttpError(404, "Item not found");
  }

  const q = price(
    p,
    req.body.units,
    req.body.startDate
  );

  const clash = await Rental.count({
    where: busyWhere(
      p.id,
      q.startDate,
      q.endDate
    )
  });

  res.json({
    units: q.units,
    startDate: q.startDate,
    endDate: q.endDate,
    rentAmount: q.rentAmount,
    deposit: q.deposit,
    total: q.total,
    available: !clash
  });
}));

// Create booking
router.post("/", auth, wrap(async (req, res) => {
  const phone = cleanPhone(req.body.phone);

  if (!phone) {
    throw new HttpError(
      400,
      "Enter a valid 10-digit mobile number for booking updates"
    );
  }

  const method =
    req.body.method === "cod" ? "cod" : "online";

  if (
    method === "online" &&
    !(process.env.CASHFREE_APP_ID &&
      process.env.CASHFREE_SECRET_KEY)
  ) {
    throw new HttpError(
      503,
      "Online payment is not available right now. Choose Cash on Delivery or contact us."
    );
  }

  const user = await User.findByPk(req.user.id);

  if (!user) {
    throw new HttpError(401, "Please login again");
  }

  const pendingCount = await Rental.count({
    where: {
      UserId: user.id,
      status: {
        [Op.in]: ["pending", "reserved"]
      },
      holdExpires: {
        [Op.gt]: new Date()
      }
    }
  });

  if (pendingCount >= 3) {
    throw new HttpError(
      429,
      "You already have pending bookings. Please wait for them to be confirmed or expire."
    );
  }

  const rental = await sequelize.transaction(async (t) => {
    const p = await Product.findByPk(
      req.body.productId,
      {
        transaction: t,
        lock: t.LOCK.UPDATE
      }
    );

    if (!p || p.status !== "available") {
      throw new HttpError(404, "Item not available");
    }

    const q = price(
      p,
      req.body.units,
      req.body.startDate
    );

    const clash = await Rental.count({
      where: busyWhere(
        p.id,
        q.startDate,
        q.endDate
      ),
      transaction: t
    });

    if (clash) {
      throw new HttpError(
        409,
        "Sorry, these dates were just booked. Try different dates."
      );
    }

    return Rental.create({
      ...q,
      unitType: p.durationUnit,

      status:
        method === "cod" ? "reserved" : "pending",

      paymentMethod: method,

      ProductId: p.id,
      UserId: user.id,

      holdExpires: new Date(
        Date.now() +
        (
          method === "cod"
            ? COD_HOLD_HOURS * 3600e3
            : HOLD_MINUTES * 60000
        )
      )
    }, {
      transaction: t
    });
  });

  if (user.phone !== phone) {
    await user.update({ phone });
  }

  // Cash on delivery
  if (method === "cod") {
    Product.findByPk(rental.ProductId)
      .then((p) =>
        notify.bookingRequested(rental, p, user)
      )
      .catch((e) =>
        console.error("[notify]", e.message)
      );

    return res.status(201).json({
      rentalId: rental.id,
      cod: true
    });
  }

  // Create Cashfree payment order
  try {
    const baseUrl =
      process.env.CASHFREE_ENV === "production"
        ? "https://api.cashfree.com/pg"
        : "https://sandbox.cashfree.com/pg";

    const appUrl =
      (process.env.CLIENT_URL || "").replace(/\/$/, "");

    if (!appUrl) {
      throw new Error("CLIENT_URL is not configured");
    }

    const cashfreeOrderId =
      `RL_${rental.id}_${Date.now()}`;

    const response = await fetch(
      `${baseUrl}/orders`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          "x-client-id": process.env.CASHFREE_APP_ID,
          "x-client-secret": process.env.CASHFREE_SECRET_KEY,
          "x-api-version": "2025-01-01"
        },
        body: JSON.stringify({
          order_id: cashfreeOrderId,
          order_amount: Number(
            Number(rental.total).toFixed(2)
          ),
          order_currency: "INR",

          customer_details: {
            customer_id: `rentloop_${user.id}`.slice(0, 50),
            customer_name: String(
              user.name || "RentLoop Customer"
            ).slice(0, 100),
            customer_email: user.email,
            customer_phone: phone
          },

          order_meta: {
            return_url: `${appUrl}/payment-return.html`
          },

          order_note: `RentLoop booking RL-${rental.id}`
        })
      }
    );

    const payload = await response.json().catch(() => ({}));

    if (!response.ok || !payload.payment_session_id) {
      console.error(
        "Cashfree order create failed:",
        response.status,
        payload
      );

      throw new Error(
        payload.message || `Cashfree API ${response.status}`
      );
    }

    // Existing database columns are retained.
    // They store Cashfree order/payment IDs for new bookings.
    await rental.update({
      razorpayOrderId: cashfreeOrderId
    });

    res.status(201).json({
      rentalId: rental.id,
      orderId: cashfreeOrderId,
      paymentSessionId: payload.payment_session_id,
      cashfreeMode:
        process.env.CASHFREE_ENV === "production"
          ? "production"
          : "sandbox",
      holdMinutes: HOLD_MINUTES
    });

  } catch (e) {
    console.error(
      "Cashfree order create failed:",
      e.message
    );

    await rental.update({
      status: "cancelled"
    });

    throw new HttpError(
      502,
      "Cashfree could not create the payment. Please try again."
    );
  }
}));

// Get Cashfree order details from the server
async function getCashfreeOrder(orderId) {
  const baseUrl =
    process.env.CASHFREE_ENV === "production"
      ? "https://api.cashfree.com/pg"
      : "https://sandbox.cashfree.com/pg";

  const response = await fetch(
    `${baseUrl}/orders/${encodeURIComponent(orderId)}`,
    {
      headers: {
        Accept: "application/json",
        "x-client-id": process.env.CASHFREE_APP_ID,
        "x-client-secret": process.env.CASHFREE_SECRET_KEY,
        "x-api-version": "2025-01-01"
      }
    }
  );

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    console.error(
      "Cashfree fetch order failed:",
      response.status,
      data
    );

    throw new HttpError(
      502,
      "Unable to verify payment with Cashfree"
    );
  }

  return data;
}

// Get successful Cashfree payment
async function getSuccessfulCashfreePayment(orderId) {
  const baseUrl =
    process.env.CASHFREE_ENV === "production"
      ? "https://api.cashfree.com/pg"
      : "https://sandbox.cashfree.com/pg";

  const response = await fetch(
    `${baseUrl}/orders/${encodeURIComponent(orderId)}/payments`,
    {
      headers: {
        Accept: "application/json",
        "x-client-id": process.env.CASHFREE_APP_ID,
        "x-client-secret": process.env.CASHFREE_SECRET_KEY,
        "x-api-version": "2025-01-01"
      }
    }
  );

  const payments = await response.json().catch(() => []);

  if (!response.ok || !Array.isArray(payments)) {
    throw new HttpError(
      502,
      "Unable to verify payment details with Cashfree"
    );
  }

  return payments.find(
    (p) => p.payment_status === "SUCCESS"
  ) || null;
}

// Confirm payment only after verifying with Cashfree
async function confirmPayment(orderId) {
  const rental = await Rental.findOne({
    where: {
      razorpayOrderId: orderId
    }
  });

  if (!rental) {
    throw new HttpError(404, "Booking not found");
  }

  if (
    rental.paymentStatus === "paid" &&
    rental.razorpayPaymentId
  ) {
    return rental;
  }

  const order = await getCashfreeOrder(orderId);

  if (order.order_status !== "PAID") {
    return rental;
  }

  const successfulPayment =
    await getSuccessfulCashfreePayment(orderId);

  if (!successfulPayment) {
    throw new HttpError(
      409,
      "Cashfree has not confirmed a successful payment yet"
    );
  }

  const paidAmount = Number(order.order_amount);
  const expectedAmount =
    Number(Number(rental.total).toFixed(2));

  if (
    order.order_currency !== "INR" ||
    Math.abs(paidAmount - expectedAmount) > 0.009
  ) {
    throw new HttpError(
      400,
      "Payment amount does not match this booking"
    );
  }

  const paymentId =
    String(successfulPayment.cf_payment_id);

  const result = await sequelize.transaction(async (t) => {
    const locked = await Rental.findOne({
      where: {
        id: rental.id
      },
      transaction: t,
      lock: t.LOCK.UPDATE
    });

    if (
      locked.paymentStatus === "paid" &&
      locked.razorpayPaymentId
    ) {
      return {
        rental: locked,
        first: false
      };
    }

    let status = "active";

    if (locked.status === "expired") {
      const clash = await Rental.count({
        where: {
          ...busyWhere(
            locked.ProductId,
            locked.startDate,
            locked.endDate
          ),
          id: {
            [Op.ne]: locked.id
          }
        },
        transaction: t
      });

      if (clash) {
        status = "refund_due";
      }
    }

    await locked.update({
      status,
      paymentStatus: "paid",
      razorpayPaymentId: paymentId,
      paidAt: new Date()
    }, {
      transaction: t
    });

    return {
      rental: locked,
      first: true
    };
  });

  if (
    result.first &&
    result.rental.status === "active"
  ) {
    Promise.all([
      Product.findByPk(result.rental.ProductId),
      User.findByPk(result.rental.UserId)
    ])
      .then(([p, u]) =>
        notify.bookingConfirmed(result.rental, p, u)
      )
      .catch((e) =>
        console.error("[notify]", e.message)
      );
  }

  if (result.rental.status === "refund_due") {
    console.error(
      `REFUND NEEDED: booking RL-${result.rental.id}, Cashfree payment ${paymentId}`
    );
  }

  return result.rental;
}

// Cancel a pending/unpaid booking (customer-initiated, e.g. after checkout failure)
// Verifies with Cashfree that no payment has succeeded before cancelling.
router.post("/:id/cancel", auth, wrap(async (req, res) => {
  const rental = await Rental.findByPk(req.params.id);

  if (!rental) {
    throw new HttpError(404, "Booking not found");
  }

  if (rental.UserId !== req.user.id) {
    throw new HttpError(403, "This booking is not yours");
  }

  if (rental.paymentStatus === "paid") {
    throw new HttpError(400, "Cannot cancel a booking that has already been paid");
  }

  if (rental.status !== "pending" && rental.status !== "reserved") {
    throw new HttpError(
      400,
      "Only pending or reserved bookings can be cancelled"
    );
  }

  // If a Cashfree order exists, verify payment has not succeeded before cancelling
  if (rental.razorpayOrderId) {
    try {
      const order = await getCashfreeOrder(rental.razorpayOrderId);
      if (order.order_status === "PAID") {
        throw new HttpError(
          400,
          "Payment has already been received for this booking"
        );
      }
    } catch (e) {
      if (e instanceof HttpError) {
        throw e;
      }
      // Cashfree unreachable: log and still allow cancel for abandoned bookings
      console.error(
        "Cashfree verification skipped during cancel:",
        e.message
      );
    }
  }

  await rental.update({
    status: "cancelled",
    paymentStatus: "unpaid"
  });

  res.json({
    message: "Booking cancelled",
    rentalId: rental.id
  });
}));

// Verify Cashfree order after customer returns from checkout
router.post("/verify", auth, wrap(async (req, res) => {
  const orderId = String(req.body.order_id || "");

  if (!orderId) {
    throw new HttpError(
      400,
      "Missing Cashfree order ID"
    );
  }

  const owned = await Rental.findOne({
    where: {
      razorpayOrderId: orderId,
      UserId: req.user.id
    }
  });

  if (!owned) {
    throw new HttpError(
      403,
      "This booking is not yours"
    );
  }

  const r = await confirmPayment(orderId);

  res.json({
    status: r.status,
    paymentStatus: r.paymentStatus,
    rentalId: r.id
  });
}));

// Cashfree webhook
async function webhook(req, res) {
  try {
    const signature =
      req.headers["x-webhook-signature"];

    const timestamp =
      req.headers["x-webhook-timestamp"];

    const secret =
      process.env.CASHFREE_SECRET_KEY;

    if (
      !signature ||
      !timestamp ||
      !secret ||
      !Buffer.isBuffer(req.body)
    ) {
      return res.status(400).end();
    }

    const expected = crypto
      .createHmac("sha256", secret)
      .update(
        String(timestamp) + req.body.toString("utf8")
      )
      .digest("base64");

    if (!safeEqual(expected, signature)) {
      return res.status(400).end();
    }

    const event = JSON.parse(
      req.body.toString("utf8")
    );

    const orderId =
      event?.data?.order?.order_id ||
      event?.data?.order_id;

    if (orderId) {
      if (event.type === "PAYMENT_SUCCESS_WEBHOOK") {
        await confirmPayment(orderId);
      } else if (
        event.type === "PAYMENT_FAILED_WEBHOOK" ||
        event.type === "PAYMENT_CANCELLED_WEBHOOK"
      ) {
        // Payment failed or was cancelled: release the pending booking
        const rental = await Rental.findOne({
          where: {
            razorpayOrderId: orderId,
            status: { [Op.in]: ["pending", "reserved"] },
            paymentStatus: "unpaid"
          }
        });

        if (rental) {
          await rental.update({
            status: "cancelled",
            paymentStatus: "unpaid"
          });
          console.log(
            `[webhook] Booking RL-${rental.id} cancelled due to ${event.type}`
          );
        }
      }
    }

    return res.json({
      ok: true
    });

  } catch (e) {
    console.error(
      "Cashfree webhook error:",
      e.message
    );

    return res.status(500).end();
  }
}

// Safe string comparison
const safeEqual = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));

  return (
    x.length === y.length &&
    crypto.timingSafeEqual(x, y)
  );
};

// Customer booking history
router.get("/mine", auth, wrap(async (req, res) => {
  const rows = await Rental.findAll({
   where: {
  UserId: req.user.id,
  status: {
    [Op.in]: [
      "pending",
      "reserved",
      "active",
      "returned",
      "closed",
      "refund_due",
      "cancelled",
      "expired"
    ]
  }
},

    order: [["createdAt", "DESC"]],

    attributes: {
      exclude: [
        "razorpayPaymentId",
        "commissionPct",
        "commissionAmount",
        "ownerPayout"
      ]
    },

    include: [
      {
        model: Product,
        attributes: [
          "id",
          "title",
          "images",
          "city",
          "area"
        ]
      },

      {
        model: Review,
        attributes: ["rating"]
      }
    ]
  });

  res.json(rows);
}));

// ---------- ADMIN BOOKING MANAGEMENT ----------

// View all bookings
router.get("/admin/all", auth, admin, wrap(async (req, res) => {
  res.json(
    await Rental.findAll({
      where: {
        status: {
          [Op.ne]: "pending"
        }
      },

      order: [["createdAt", "DESC"]],

      limit: 300,

      include: [
        {
          model: Product,
          attributes: [
            "title",
            "ownerName",
            "ownerPhone"
          ]
        },

        {
          model: User,
          attributes: [
            "name",
            "email",
            "phone"
          ]
        }
      ]
    })
  );
}));

// Admin updates booking
router.put("/admin/:id", auth, admin, wrap(async (req, res) => {
  const r = await Rental.findByPk(req.params.id);

  if (!r) {
    throw new HttpError(
      404,
      "Booking not found"
    );
  }

  const {
    status,
    paymentStatus
  } = req.body;

  const data = {};

  if (status) {
    if (
      ![
        "active",
        "returned",
        "closed",
        "cancelled"
      ].includes(status)
    ) {
      throw new HttpError(
        400,
        "Invalid status"
      );
    }

    data.status = status;

    if (status === "closed") {
      data.depositRefunded =
        !!req.body.depositRefunded;

      data.paymentStatus = "paid";

      if (!r.paidAt) {
        data.paidAt = new Date();
      }
    }
  }

  if (paymentStatus === "paid") {
    data.paymentStatus = "paid";

    if (!r.paidAt) {
      data.paidAt = new Date();
    }
  }

  if (req.body.damageNote) {
    data.damageNote =
      String(req.body.damageNote).slice(0, 500);
  }

  const wasClosed = r.status === "closed";
  const wasReserved = r.status === "reserved";

  await r.update(data);

  if (status === "closed" && !wasClosed) {
    await Product.increment(
      "timesRented",
      {
        by: 1,
        where: {
          id: r.ProductId
        }
      }
    );
  }

  if (status === "active" && wasReserved) {
    Promise.all([
      Product.findByPk(r.ProductId),
      User.findByPk(r.UserId)
    ])
      .then(([p, u]) =>
        notify.bookingConfirmed(r, p, u)
      )
      .catch((e) =>
        console.error("[notify]", e.message)
      );
  }

  res.json(r);
}));

// Expire unpaid holds
const expireHolds = () =>
  Rental.update(
    {
      status: "expired"
    },
    {
      where: {
        status: {
          [Op.in]: ["pending", "reserved"]
        },

        holdExpires: {
          [Op.lt]: new Date()
        }
      }
    }
  );

module.exports = {
  router,
  webhook,
  expireHolds,
  confirmPayment
};
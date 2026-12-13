// Booking + payment (Razorpay)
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
    !(process.env.RAZORPAY_KEY_ID &&
      process.env.RAZORPAY_KEY_SECRET)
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

  // Razorpay order
  try {
    const r = await fetch(
      "https://api.razorpay.com/v1/orders",
      {
        method: "POST",

        headers: {
          "Content-Type": "application/json",

          Authorization:
            "Basic " +
            Buffer.from(
              `${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`
            ).toString("base64")
        },

        body: JSON.stringify({
          amount: Math.round(rental.total * 100),
          currency: "INR",
          receipt: "RL-" + rental.id,
          notes: {
            rentalId: String(rental.id)
          }
        })
      }
    );

    if (!r.ok) {
      throw new Error("Razorpay " + r.status);
    }

    await rental.update({
      razorpayOrderId: (await r.json()).id
    });

  } catch (e) {
    console.error(
      "Order create failed:",
      e.message
    );

    await rental.update({
      status: "cancelled"
    });

    throw new HttpError(
      502,
      "Payment service is busy. Please try again in a moment."
    );
  }

  res.status(201).json({
    rentalId: rental.id,
    orderId: rental.razorpayOrderId,
    amount: Math.round(rental.total * 100),
    keyId: process.env.RAZORPAY_KEY_ID,
    holdMinutes: HOLD_MINUTES
  });
}));

// Confirm payment
async function confirmPayment(orderId, paymentId) {
  const result = await sequelize.transaction(async (t) => {
    const rental = await Rental.findOne({
      where: {
        razorpayOrderId: orderId
      },
      transaction: t,
      lock: t.LOCK.UPDATE
    });

    if (!rental) {
      throw new HttpError(404, "Booking not found");
    }

    if (
      rental.status === "active" ||
      rental.razorpayPaymentId
    ) {
      return {
        rental,
        first: false
      };
    }

    if (
      ["cancelled", "returned", "closed"].includes(
        rental.status
      )
    ) {
      return {
        rental,
        first: false
      };
    }

    let status = "active";

    if (rental.status === "expired") {
      const clash = await Rental.count({
        where: {
          ...busyWhere(
            rental.ProductId,
            rental.startDate,
            rental.endDate
          ),

          id: {
            [Op.ne]: rental.id
          }
        },
        transaction: t
      });

      if (clash) {
        status = "refund_due";
      }
    }

    await rental.update({
      status,
      paymentStatus: "paid",
      razorpayPaymentId: paymentId,
      paidAt: new Date()
    }, {
      transaction: t
    });

    return {
      rental,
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
        notify.bookingConfirmed(
          result.rental,
          p,
          u
        )
      )
      .catch((e) =>
        console.error("[notify]", e.message)
      );
  }

  if (result.rental.status === "refund_due") {
    console.error(
      `REFUND NEEDED: booking RL-${result.rental.id}, payment ${paymentId}`
    );
  }

  return result.rental;
}

const safeEqual = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));

  return (
    x.length === y.length &&
    crypto.timingSafeEqual(x, y)
  );
};

// Verify Razorpay payment
router.post("/verify", auth, wrap(async (req, res) => {
  const {
    razorpay_order_id: o,
    razorpay_payment_id: p,
    razorpay_signature: s
  } = req.body;

  if (!o || !p || !s) {
    throw new HttpError(
      400,
      "Missing payment details"
    );
  }

  const expected = crypto
    .createHmac(
      "sha256",
      process.env.RAZORPAY_KEY_SECRET
    )
    .update(`${o}|${p}`)
    .digest("hex");

  if (!safeEqual(expected, s)) {
    throw new HttpError(
      400,
      "Payment verification failed"
    );
  }

  const owned = await Rental.findOne({
    where: {
      razorpayOrderId: o,
      UserId: req.user.id
    }
  });

  if (!owned) {
    throw new HttpError(
      403,
      "This booking is not yours"
    );
  }

  const r = await confirmPayment(o, p);

  res.json({
    status: r.status,
    rentalId: r.id
  });
}));

// Razorpay webhook
async function webhook(req, res) {
  try {
    const sig =
      req.headers["x-razorpay-signature"];

    const secret =
      process.env.RAZORPAY_WEBHOOK_SECRET;

    if (!secret || !sig) {
      return res.status(400).end();
    }

    const expected = crypto
      .createHmac("sha256", secret)
      .update(req.body)
      .digest("hex");

    if (!safeEqual(expected, sig)) {
      return res.status(400).end();
    }

    const ev = JSON.parse(
      req.body.toString()
    );

    const pay =
      ev.payload &&
      ev.payload.payment &&
      ev.payload.payment.entity;

    if (
      (
        ev.event === "payment.captured" ||
        ev.event === "order.paid"
      ) &&
      pay
    ) {
      await confirmPayment(
        pay.order_id,
        pay.id
      );
    }

    res.json({ ok: true });

  } catch (e) {
    console.error(
      "Webhook error:",
      e.message
    );

    res.status(500).end();
  }
}

// Customer booking history
router.get("/mine", auth, wrap(async (req, res) => {
  const rows = await Rental.findAll({
    where: {
      UserId: req.user.id,
      status: {
        [Op.in]: [
          "reserved",
          "active",
          "returned",
          "closed",
          "refund_due"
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
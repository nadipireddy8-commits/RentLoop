// Admin dashboard: stats, QR poster, ML model

const router = require("express").Router();

const QRCode = require("qrcode");
const { Op } = require("sequelize");

const {
  Product,
  Rental,
  User,
  Lead
} = require("../models");

const {
  wrap,
  auth,
  admin
} = require("../middleware");

const ml = require("../ml");

// All routes in this file require admin access
router.use(auth, admin);

// Dashboard statistics
router.get("/stats", wrap(async (req, res) => {
  const live = {
    [Op.in]: [
      "active",
      "returned",
      "closed"
    ]
  };

  const paid = {
    status: live,
    paymentStatus: "paid"
  };

  const unpaid = {
    status: live,
    paymentStatus: "unpaid"
  };

  const [
    items,
    users,
    active,
    bookings,
    revenue,
    commission,
    commissionPending,
    ownerPayout,
    reserved,
    refundsDue,
    newLeads
  ] = await Promise.all([
    Product.count(),

    User.count(),

    Rental.count({
      where: {
        status: "active"
      }
    }),

    Rental.count({
      where: {
        status: live
      }
    }),

    Rental.sum("total", {
      where: paid
    }),

    Rental.sum("commissionAmount", {
      where: paid
    }),

    Rental.sum("commissionAmount", {
      where: unpaid
    }),

    Rental.sum("ownerPayout", {
      where: paid
    }),

    Rental.count({
      where: {
        status: "reserved"
      }
    }),

    Rental.count({
      where: {
        status: "refund_due"
      }
    }),

    Lead.count({
      where: {
        status: "new"
      }
    })
  ]);

  res.json({
    items,
    users,
    active,
    bookings,

    revenue: revenue || 0,

    commission: commission || 0,

    commissionPending:
      commissionPending || 0,

    ownerPayout: ownerPayout || 0,

    reserved,
    refundsDue,
    newLeads
  });
}));

// QR code
router.get("/qr", wrap(async (req, res) => {
  const base = (
    process.env.CLIENT_URL ||
    `${req.protocol}://${req.get("host")}`
  ).replace(/\/$/, "");

  const url = base + "/?ref=qr";

  res.json({
    url,

    image: await QRCode.toDataURL(
      url,
      {
        width: 400,
        margin: 2
      }
    )
  });
}));

// Commission AI information
router.get("/ml", wrap(async (req, res) => {
  res.json(await ml.info());
}));

// Retrain commission AI
router.post(
  "/ml/retrain",
  wrap(async (req, res) => {
    res.json(await ml.train());
  })
);

module.exports = router;
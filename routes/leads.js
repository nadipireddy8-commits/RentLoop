// Rent out your item requests

const router = require("express").Router();

const { Lead } = require("../models");

const {
  HttpError,
  wrap,
  auth,
  admin,
  cleanPhone
} = require("../middleware");

// Public owner request form
router.post("/", wrap(async (req, res) => {
  const name = String(
    req.body.name || ""
  ).trim().slice(0, 60);

  const itemName = String(
    req.body.itemName || ""
  ).trim().slice(0, 100);

  const phone = cleanPhone(req.body.phone);

  if (name.length < 2) {
    throw new HttpError(400, "Enter your name");
  }

  if (!phone) {
    throw new HttpError(
      400,
      "Enter a valid 10-digit mobile number"
    );
  }

  if (itemName.length < 2) {
    throw new HttpError(
      400,
      "Tell us which item you want to rent out"
    );
  }

  await Lead.create({
    name,
    phone,
    itemName,

    expectedRent: String(
      req.body.expectedRent || ""
    ).slice(0, 60),

    city: String(
      req.body.city || ""
    ).slice(0, 60),

    note: String(
      req.body.note || ""
    ).slice(0, 500)
  });

  res.status(201).json({
    message: "Thanks! We will call you soon."
  });
}));

// Admin: view owner requests
router.get(
  "/admin",
  auth,
  admin,
  wrap(async (req, res) => {
    res.json(
      await Lead.findAll({
        order: [["createdAt", "DESC"]],
        limit: 200
      })
    );
  })
);

// Admin: update owner request status
router.put(
  "/admin/:id",
  auth,
  admin,
  wrap(async (req, res) => {
    const l = await Lead.findByPk(req.params.id);

    if (!l) {
      throw new HttpError(404, "Not found");
    }

    if (
      ![
        "new",
        "contacted",
        "listed",
        "rejected"
      ].includes(req.body.status)
    ) {
      throw new HttpError(
        400,
        "Invalid status"
      );
    }

    res.json(
      await l.update({
        status: req.body.status
      })
    );
  })
);

module.exports = router;
const router = require("express").Router();

const { Lead, Product } = require("../models");
const { HttpError, wrap, auth, admin, cleanPhone } =
  require("../middleware");

const ml = require("../ml");

const CATEGORIES = [
  "Clothes", "Electronics", "College",
  "Event", "Outdoor", "Tools", "Other"
];

// PUBLIC: SUBMIT OWNER REQUEST
router.post("/", wrap(async (req, res) => {
  const name = String(req.body.name || "").trim().slice(0, 60);
  const itemName = String(req.body.itemName || "").trim().slice(0, 100);
  const phone = cleanPhone(req.body.phone);

  if (name.length < 2) throw new HttpError(400, "Enter your name");
  if (!phone) throw new HttpError(400, "Enter a valid mobile number");
  if (itemName.length < 2) throw new HttpError(400, "Enter product name");

  const images = Array.isArray(req.body.images)
    ? req.body.images.slice(0, 5)
    : [];

  for (const image of images) {
    const valid =
      typeof image === "string" &&
      (
        /^https:\/\//i.test(image) ||
        /^data:image\/(jpeg|jpg|png|webp);base64,/i.test(image)
      );

    if (!valid) {
      throw new HttpError(400, "Invalid product image");
    }
  }

  const productDetails = {
    category: CATEGORIES.includes(req.body.category)
      ? req.body.category : "Other",

    description: String(req.body.description || "").slice(0, 2000),
    actualPrice: Number(req.body.actualPrice),
    rentPrice: Number(req.body.rentPrice),

    durationUnit: ["day", "week", "month"].includes(req.body.durationUnit)
      ? req.body.durationUnit : "day",

    deposit: Number(req.body.deposit || 0),

    condition: ["new", "good", "fair"].includes(req.body.condition)
      ? req.body.condition : "good",

    city: String(req.body.city || "").trim().slice(0, 60),
    area: String(req.body.area || "").trim().slice(0, 100)
  };

  if (
    !Number.isFinite(productDetails.actualPrice) ||
    productDetails.actualPrice <= 0 ||
    !Number.isFinite(productDetails.rentPrice) ||
    productDetails.rentPrice <= 0 ||
    !Number.isFinite(productDetails.deposit) ||
    productDetails.deposit < 0
  ) {
    throw new HttpError(400, "Enter valid product prices");
  }

  if (!productDetails.city) {
    throw new HttpError(400, "Enter your city");
  }

  await Lead.create({
    name,
    phone,
    itemName,

    expectedRent: String(req.body.expectedRent || "").slice(0, 60),
    city: productDetails.city,
    note: String(req.body.note || "").slice(0, 500),

    productDetails,
    images,
    status: "new"
  });

  res.status(201).json({
    success: true,
    message: "Product submitted successfully"
  });
}));

// ADMIN: VIEW REQUESTS
router.get("/admin", auth, admin, wrap(async (req, res) => {
  res.json(await Lead.findAll({
    order: [["createdAt", "DESC"]],
    limit: 200
  }));
}));

// ADMIN: UPDATE REQUEST STATUS
router.put("/admin/:id", auth, admin, wrap(async (req, res) => {
  const lead = await Lead.findByPk(req.params.id);

  if (!lead) throw new HttpError(404, "Request not found");

  if (!["new", "contacted", "listed", "rejected"].includes(req.body.status)) {
    throw new HttpError(400, "Invalid status");
  }

  await lead.update({ status: req.body.status });

  res.json({
    success: true,
    lead
  });
}));

// ADMIN: ACCEPT REQUEST AND CREATE PRODUCT
router.post("/admin/:id/accept", auth, admin, wrap(async (req, res) => {
  const lead = await Lead.findByPk(req.params.id);

  if (!lead) throw new HttpError(404, "Request not found");

  if (lead.status === "listed") {
    throw new HttpError(400, "This request is already listed");
  }

  const b = req.body;

  const title = String(b.title || "").trim();

  if (title.length < 3) {
    throw new HttpError(400, "Enter a valid product name");
  }

  const actualPrice = Number(b.actualPrice);
  const rentPrice = Number(b.rentPrice);
  const deposit = Number(b.deposit || 0);

  if (
    !Number.isFinite(actualPrice) || actualPrice <= 0 ||
    !Number.isFinite(rentPrice) || rentPrice <= 0 ||
    !Number.isFinite(deposit) || deposit < 0
  ) {
    throw new HttpError(400, "Enter valid prices");
  }

  const images = Array.isArray(b.images) ? b.images.slice(0, 5) : [];

  for (const image of images) {
    if (
      typeof image !== "string" ||
      !(
        /^https:\/\//i.test(image) ||
        /^data:image\/(jpeg|jpg|png|webp);base64,/i.test(image)
      )
    ) {
      throw new HttpError(400, "Invalid product image");
    }
  }

  const product = {
    title,
    category: CATEGORIES.includes(b.category) ? b.category : "Other",
    description: String(b.description || "").slice(0, 2000),
    images,

    actualPrice,
    rentPrice,

    durationUnit: ["day", "week", "month"].includes(b.durationUnit)
      ? b.durationUnit : "day",

    minUnits: Math.max(1, Number(b.minUnits || 1)),
    maxUnits: Math.max(1, Number(b.maxUnits || 30)),
    deposit,

    condition: ["new", "good", "fair"].includes(b.condition)
      ? b.condition : "good",

    city: String(b.city || "").trim().slice(0, 60),
    area: String(b.area || "").trim().slice(0, 100),

    ownerName: lead.name,
    ownerPhone: lead.phone,
    status: "available"
  };

  if (product.maxUnits < product.minUnits) {
    throw new HttpError(400, "Maximum duration must be at least minimum duration");
  }

  const commissionPct =
    b.commissionPct !== undefined && b.commissionPct !== ""
      ? Math.min(50, Math.max(0, Number(b.commissionPct)))
      : await ml.predict(product);

  product.commissionPct = commissionPct;
  product.commissionManual = b.commissionPct !== undefined && b.commissionPct !== "";

  const created = await Product.create(product);

  await lead.update({ status: "listed" });

  res.status(201).json({
    success: true,
    message: "Product added successfully",
    product: created
  });
}));

// ADMIN: DELETE REQUEST
router.delete("/admin/:id", auth, admin, wrap(async (req, res) => {
  const lead = await Lead.findByPk(req.params.id);

  if (!lead) throw new HttpError(404, "Request not found");

  await lead.destroy();

  res.json({
    success: true,
    message: "Request deleted"
  });
}));

module.exports = router;
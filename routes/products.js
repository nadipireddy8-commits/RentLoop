// Items: public browsing, reviews, and admin add/edit

const router = require("express").Router();
const { Op } = require("sequelize");
const { Product, Rental, Review, User, sequelize } = require("../models");
const { HttpError, wrap, auth, admin } = require("../middleware");
const ml = require("../ml");

const PRIVATE = ["ownerName", "ownerPhone", "commissionPct", "commissionManual"];
const CATEGORIES = ["Clothes", "Electronics", "College", "Event", "Outdoor", "Tools", "Other"];

const today = () =>
  new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);

// In-memory cache
const cache = new Map();

const cached = async (key, fn) => {
  const hit = cache.get(key);

  if (hit && hit.exp > Date.now()) return hit.val;

  const val = await fn();

  cache.set(key, {
    val,
    exp: Date.now() + 15000
  });

  if (cache.size > 300) cache.clear();

  return val;
};

const bust = () => cache.clear();

// Validate and clean product form
function readItem(b) {
  const num = (v, name, min = 0) => {
    const n = Number(v);

    if (!Number.isFinite(n) || n < min) {
      throw new HttpError(400, `${name} is invalid`);
    }

    return n;
  };

  const title = String(b.title || "").trim();

  if (title.length < 3) {
    throw new HttpError(400, "Item name is required");
  }

  const images = (
  Array.isArray(b.images)
    ? b.images
    : String(b.images || "").split(/[\n,]+/)
)
  .map(s => s.trim())
  .filter(s =>
    /^https:\/\//i.test(s) ||
    /^data:image\/(jpeg|jpg|png|webp);base64,/i.test(s)
  )
  .slice(0, 5);

  const d = {
    title,
    category: CATEGORIES.includes(b.category) ? b.category : "Other",
    description: String(b.description || "").slice(0, 2000),
    images,

    actualPrice: num(b.actualPrice, "Actual price", 1),
    rentPrice: num(b.rentPrice, "Rent price", 1),

    durationUnit: ["day", "week", "month"].includes(b.durationUnit)
      ? b.durationUnit
      : "day",

    minUnits: Math.max(
      1,
      Math.floor(num(b.minUnits || 1, "Min duration", 1))
    ),

    maxUnits: Math.max(
      1,
      Math.floor(num(b.maxUnits || 30, "Max duration", 1))
    ),

    deposit: num(b.deposit || 0, "Deposit"),

    condition: ["new", "good", "fair"].includes(b.condition)
      ? b.condition
      : "good",

    city: String(b.city || "").trim().slice(0, 60),
    area: String(b.area || "").trim().slice(0, 100),

    status: b.status === "hidden" ? "hidden" : "available",

    ownerName: String(b.ownerName || "").trim().slice(0, 80),

    ownerPhone: String(b.ownerPhone || "")
      .replace(/\D/g, "")
      .slice(-10)
  };

  if (d.maxUnits < d.minUnits) {
    throw new HttpError(
      400,
      "Max duration must be at least min duration"
    );
  }

  return d;
}

// ---------- PUBLIC ----------

router.get("/meta", wrap(async (req, res) => {
  res.json(await cached("meta", async () => ({
    categories: CATEGORIES,

    cities: (
      await Product.findAll({
        attributes: [
          [
            sequelize.fn("DISTINCT", sequelize.col("city")),
            "city"
          ]
        ],
        where: { status: "available" },
        raw: true
      })
    )
      .map((r) => r.city)
      .filter(Boolean)
  })));
}));

router.get("/", wrap(async (req, res) => {
  const { q, category, city, sort } = req.query;

  const page = Math.max(1, parseInt(req.query.page) || 1);
  const limit = 24;

  const where = { status: "available" };

  if (category) where.category = String(category);
  if (city) where.city = String(city);

  if (q) {
    where.title = {
      [Op.like]: "%" + String(q).slice(0, 60) + "%"
    };
  }

  const order = {
    price_asc: [["rentPrice", "ASC"]],
    price_desc: [["rentPrice", "DESC"]],
    rating: [["ratingAvg", "DESC"]]
  }[sort] || [["createdAt", "DESC"]];

  const out = await cached(
    "list:" + JSON.stringify([where, order, page]),
    () =>
      Product.findAndCountAll({
        where,
        order,
        limit,
        offset: (page - 1) * limit,
        attributes: { exclude: PRIVATE }
      }).then((r) => ({
        items: r.rows,
        total: r.count,
        pages: Math.ceil(r.count / limit)
      }))
  );

  res.json(out);
}));

// ---------- ADMIN PRODUCT MANAGEMENT ----------

router.get("/admin/list", auth, admin, wrap(async (req, res) => {
  res.json(
    await Product.findAll({
      order: [["createdAt", "DESC"]]
    })
  );
}));

router.post("/admin/suggest-commission", auth, admin, wrap(async (req, res) => {
  const d = readItem({
    title: "xxx",
    ...req.body
  });

  res.json({
    commissionPct: await ml.predict(d)
  });
}));

// Add product
router.post("/", auth, admin, wrap(async (req, res) => {
  const d = readItem(req.body);

  if (
    req.body.commissionPct !== undefined &&
    req.body.commissionPct !== ""
  ) {
    d.commissionPct = Math.min(
      50,
      Math.max(0, Number(req.body.commissionPct))
    );

    d.commissionManual = true;
  } else {
    d.commissionPct = await ml.predict(d);
  }

  bust();

  res.status(201).json(await Product.create(d));
}));

// Edit product
router.put("/:id", auth, admin, wrap(async (req, res) => {
  const p = await Product.findByPk(req.params.id);

  if (!p) {
    throw new HttpError(404, "Item not found");
  }

  const d = readItem(req.body);

  if (
    req.body.commissionPct !== undefined &&
    req.body.commissionPct !== ""
  ) {
    d.commissionPct = Math.min(
      50,
      Math.max(0, Number(req.body.commissionPct))
    );

    d.commissionManual =
      d.commissionPct !== p.commissionPct || p.commissionManual;
  }

  bust();

  res.json(await p.update(d));
}));

// Delete product (hide if booking history exists)
router.delete("/:id", auth, admin, wrap(async (req, res) => {
  const p = await Product.findByPk(req.params.id);

  if (!p) {
    throw new HttpError(404, "Item not found");
  }

  if (await Rental.count({ where: { ProductId: p.id } })) {
    await p.update({ status: "hidden" });
  } else {
    await p.destroy();
  }

  bust();

  res.json({ message: "Removed" });
}));

// ---------- ONE ITEM + REVIEWS ----------

router.get("/:id", wrap(async (req, res) => {
  const p = await Product.findOne({
    where: {
      id: req.params.id,
      status: "available"
    },
    attributes: {
      exclude: PRIVATE
    }
  });

  if (!p) {
    throw new HttpError(404, "Item not found");
  }

  const [reviews, busy] = await Promise.all([
    Review.findAll({
      where: { ProductId: p.id },
      include: [
        {
          model: User,
          attributes: ["name"]
        }
      ],
      order: [["createdAt", "DESC"]],
      limit: 20
    }),

    Rental.findAll({
      attributes: ["startDate", "endDate"],
      raw: true,
      where: {
        ProductId: p.id,
        endDate: { [Op.gte]: today() },
        [Op.or]: [
          { status: "active" },
          {
            status: { [Op.in]: ["pending", "reserved"] },
            holdExpires: { [Op.gt]: new Date() }
          }
        ]
      }
    })
  ]);

  res.json({
    ...p.toJSON(),

    reviews: reviews.map((r) => ({
      rating: r.rating,
      comment: r.comment,
      name: (r.User && r.User.name || "Student").split(" ")[0],
      date: r.createdAt
    })),

    busy
  });
}));

// Customer reviews
router.post("/:id/reviews", auth, wrap(async (req, res) => {
  const rating = parseInt(req.body.rating);

  if (!(rating >= 1 && rating <= 5)) {
    throw new HttpError(400, "Choose 1 to 5 stars");
  }

  const rental = await Rental.findOne({
    where: {
      id: req.body.rentalId,
      UserId: req.user.id,
      ProductId: req.params.id,
      status: {
        [Op.in]: ["active", "returned", "closed"]
      }
    }
  });

  if (!rental) {
    throw new HttpError(
      403,
      "Only customers who rented this item can review it"
    );
  }

  if (await Review.findOne({
    where: { RentalId: rental.id }
  })) {
    throw new HttpError(
      409,
      "You already reviewed this booking"
    );
  }

  await Review.create({
    rating,
    comment: String(req.body.comment || "").slice(0, 500),
    ProductId: rental.ProductId,
    UserId: req.user.id,
    RentalId: rental.id
  });

  const agg = await Review.findOne({
    where: { ProductId: rental.ProductId },
    attributes: [
      [
        sequelize.fn("AVG", sequelize.col("rating")),
        "avg"
      ],
      [
        sequelize.fn("COUNT", sequelize.col("id")),
        "n"
      ]
    ],
    raw: true
  });

  await Product.update({
    ratingAvg: Math.round(agg.avg * 10) / 10,
    ratingCount: Number(agg.n)
  }, {
    where: { id: rental.ProductId }
  });

  bust();

  res.status(201).json({
    message: "Thanks for your review!"
  });
}));

module.exports = router;
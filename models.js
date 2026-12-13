// All database tables. Tables are created automatically on first start.
const { DataTypes: T } = require("sequelize");
const sequelize = require("./db");

const User = sequelize.define("User", {
  name: T.STRING,
  email: { type: T.STRING, allowNull: false, unique: true },
  passwordHash: T.STRING,            // empty for Google-only accounts
  googleId: { type: T.STRING, unique: true },
  picture: T.STRING(500),
  phone: T.STRING(15),               // 10-digit Indian mobile, used for WhatsApp/SMS
  role: { type: T.ENUM("user", "admin"), defaultValue: "user" }
});
User.prototype.toJSON = function () {
  const { passwordHash, googleId, ...rest } = this.get();
  return rest;
};

const Product = sequelize.define("Product", {
  title: { type: T.STRING, allowNull: false },
  category: { type: T.STRING, defaultValue: "Other" },
  description: T.TEXT,
  images: { type: T.JSON },                                   // array of image URLs
  actualPrice: { type: T.DOUBLE, allowNull: false },          // what the item costs new
  rentPrice: { type: T.DOUBLE, allowNull: false },            // rent per duration unit
  durationUnit: { type: T.ENUM("day", "week", "month"), defaultValue: "day" },
  minUnits: { type: T.INTEGER, defaultValue: 1 },
  maxUnits: { type: T.INTEGER, defaultValue: 30 },
  deposit: { type: T.DOUBLE, defaultValue: 0 },               // refundable
  condition: { type: T.ENUM("new", "good", "fair"), defaultValue: "good" },
  city: T.STRING, area: T.STRING,
  status: { type: T.ENUM("available", "hidden"), defaultValue: "available" },
  ratingAvg: { type: T.DOUBLE, defaultValue: 0 },
  ratingCount: { type: T.INTEGER, defaultValue: 0 },
  timesRented: { type: T.INTEGER, defaultValue: 0 },
  // ---- private: only admins ever see these ----
  ownerName: T.STRING, ownerPhone: T.STRING(15),
  commissionPct: { type: T.DOUBLE, defaultValue: 10 },
  commissionManual: { type: T.BOOLEAN, defaultValue: false }  // true = admin set it (used to train the ML model)
}, { indexes: [{ fields: ["status", "category"] }, { fields: ["city"] }] });

const Rental = sequelize.define("Rental", {
  units: { type: T.INTEGER, allowNull: false },
  unitType: T.STRING(10),
  startDate: { type: T.DATEONLY, allowNull: false },
  endDate: { type: T.DATEONLY, allowNull: false },
  rentAmount: T.DOUBLE, deposit: T.DOUBLE, total: T.DOUBLE,
  commissionPct: T.DOUBLE, commissionAmount: T.DOUBLE, ownerPayout: T.DOUBLE,
  // pending = waiting for payment (held 10 min), active = paid, refund_due = paid after hold expired and dates were taken
  paymentMethod: { type: T.ENUM("online", "cod"), defaultValue: "online" },
  paymentStatus: { type: T.ENUM("unpaid", "paid"), defaultValue: "unpaid" },
  // reserved = cash-on-delivery request waiting for our confirmation call (held 24h)
  status: { type: T.ENUM("pending", "reserved", "active", "returned", "closed", "cancelled", "expired", "refund_due"), defaultValue: "pending" },
  holdExpires: T.DATE,
  razorpayOrderId: { type: T.STRING, unique: true },
  razorpayPaymentId: { type: T.STRING, unique: true },       // unique = same payment can never create two bookings
  paidAt: T.DATE,
  damageNote: T.STRING(500),
  depositRefunded: { type: T.BOOLEAN, defaultValue: false }
}, { indexes: [{ fields: ["productId", "status", "startDate", "endDate"] }, { fields: ["userId"] }] });

const Review = sequelize.define("Review", {
  rating: { type: T.INTEGER, allowNull: false },
  comment: T.STRING(500)
}, { indexes: [{ unique: true, fields: ["RentalId"] }] });

// People who want to rent out their own item (they ask us to call back)
const Lead = sequelize.define("Lead", {
  name: { type: T.STRING, allowNull: false }, phone: { type: T.STRING(15), allowNull: false },
  itemName: { type: T.STRING, allowNull: false }, expectedRent: T.STRING(60), city: T.STRING(60), note: T.STRING(500),
  status: { type: T.ENUM("new", "contacted", "listed", "rejected"), defaultValue: "new" }
});

const MLModel = sequelize.define("MLModel", {
  name: { type: T.STRING, unique: true },
  weights: T.JSON, meta: T.JSON
});

User.hasMany(Rental); Rental.belongsTo(User);
Product.hasMany(Rental); Rental.belongsTo(Product);
Product.hasMany(Review); Review.belongsTo(Product);
User.hasMany(Review); Review.belongsTo(User);
Rental.hasOne(Review); Review.belongsTo(Rental);

module.exports = { sequelize, User, Product, Rental, Review, MLModel, Lead };

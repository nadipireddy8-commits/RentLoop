// npm run seed  -> adds sample items (only if the website has no items yet)
require("dotenv").config();
const { sequelize, Product } = require("./models");
const ml = require("./ml");
const S = [
  ["Formal Blazer (M/L)", "Clothes", "Perfect for presentations and placements.", 6000, 150, "day", 500, "good"],
  ["Wedding Sherwani", "Clothes", "Cream sherwani with stole.", 18000, 600, "day", 2000, "good"],
  ["Fest Costume Set", "Event", "Theme costume for college fests.", 3000, 250, "day", 700, "good"],
  ["DSLR Camera + Lens", "Electronics", "Beginner DSLR with 18-55mm lens and bag.", 35000, 700, "day", 3000, "good"],
  ["Bluetooth Party Speaker", "Electronics", "Loud portable speaker, 8 hours battery.", 6000, 200, "day", 800, "good"],
  ["Engineering Drafter Set", "College", "Mini drafter with sheets holder.", 900, 30, "day", 100, "good"],
  ["2-Person Camping Tent", "Outdoor", "Waterproof tent, easy setup.", 4500, 350, "day", 1500, "fair"],
  ["Drill Machine Kit", "Tools", "Corded drill with bits.", 3500, 200, "day", 800, "good"]
];
(async () => {
  await sequelize.sync();
  if (await Product.count()) return (console.log("Items already exist. Skipped."), process.exit());
  for (const [title, category, description, actualPrice, rentPrice, durationUnit, deposit, condition] of S) {
    const d = { title, category, description, actualPrice, rentPrice, durationUnit, deposit, condition, city: "Amaravati", area: "Near campus", images: [] };
    d.commissionPct = await ml.predict(d);
    await Product.create(d);
  }
  console.log(S.length + " sample items added");
  process.exit();
})();

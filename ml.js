// Commission prediction with machine learning (Ridge Regression, written in plain JS - no extra server needed).
// How it learns:
//  1. At first it trains on 600 synthetic examples built from sensible business rules.
//  2. Every time you set a commission yourself in the admin dashboard, that item becomes a REAL training example.
//  3. Click "Retrain" in admin and the model re-learns, weighting your real decisions 10x more.
const { Product, MLModel } = require("./models");

const CATS = ["Clothes", "Electronics", "College", "Event", "Outdoor", "Tools"];
const UNIT_DAYS = { day: 1, week: 7, month: 30 };
const COND = { new: 1, good: 0.7, fair: 0.4 };
const MIN = 5, MAX = 30;

// Turn an item into numbers the model can learn from
function features(p) {
  const daily = p.rentPrice / (UNIT_DAYS[p.durationUnit] || 1);
  return [
    Math.log(1 + p.actualPrice),                       // how expensive the item is
    (daily / Math.max(p.actualPrice, 1)) * 100,        // daily rent as % of item price
    COND[p.condition] ?? 0.7,                          // condition
    (p.ratingAvg || 0) / 5,                            // rating
    Math.log(1 + (p.timesRented || 0)),                // demand so far
    ...CATS.map((c) => (p.category === c ? 1 : 0))     // category
  ];
}

// ----- synthetic data (seeded so results are repeatable) -----
function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function synthetic(n = 600) {
  const r = rng(42), rows = [];
  const bonus = { Electronics: 4, Event: 3, Outdoor: 2, Tools: 1, College: -1, Clothes: -1 };
  for (let i = 0; i < n; i++) {
    const cat = CATS[Math.floor(r() * CATS.length)];
    const actualPrice = Math.exp(5.3 + r() * 5.5);                  // about 200 to 30000+
    const durationUnit = ["day", "week", "month"][Math.floor(r() * 3)];
    const rentPrice = (actualPrice * (0.01 + r() * 0.03)) * (UNIT_DAYS[durationUnit]);
    const condition = ["new", "good", "fair"][Math.floor(r() * 3)];
    const p = { category: cat, actualPrice, rentPrice, durationUnit, condition,
      ratingAvg: r() < 0.3 ? 0 : 3 + r() * 2, timesRented: Math.floor(r() * 40) };
    let y = 10 + (bonus[cat] || 0) + (actualPrice > 10000 ? 2 : 0) + (condition === "fair" ? -2 : condition === "new" ? 1 : 0)
      + (p.ratingAvg >= 4.5 ? 1.5 : 0) + Math.min(3, p.timesRented * 0.1) + (r() - 0.5) * 1.6;
    rows.push({ x: features(p), y: Math.min(MAX, Math.max(MIN, y)), w: 1 });
  }
  return rows;
}

// ----- ridge regression: w = (XtX + lambda*I)^-1 Xty -----
function solve(A, b) {                                // Gaussian elimination
  const n = b.length, M = A.map((row, i) => [...row, b[i]]);
  for (let i = 0; i < n; i++) {
    let p = i; for (let k = i + 1; k < n; k++) if (Math.abs(M[k][i]) > Math.abs(M[p][i])) p = k;
    [M[i], M[p]] = [M[p], M[i]];
    for (let k = i + 1; k < n; k++) { const f = M[k][i] / M[i][i]; for (let j = i; j <= n; j++) M[k][j] -= f * M[i][j]; }
  }
  const x = Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) { let s = M[i][n]; for (let j = i + 1; j < n; j++) s -= M[i][j] * x[j]; x[i] = s / M[i][i]; }
  return x;
}
function fit(rows, lambda = 1) {
  const d = rows[0].x.length;
  const mean = Array(d).fill(0), std = Array(d).fill(0);
  rows.forEach((r) => r.x.forEach((v, j) => (mean[j] += v / rows.length)));
  rows.forEach((r) => r.x.forEach((v, j) => (std[j] += (v - mean[j]) ** 2 / rows.length)));
  std.forEach((v, j) => (std[j] = Math.sqrt(v) || 1));
  const X = rows.map((r) => [1, ...r.x.map((v, j) => (v - mean[j]) / std[j])]);
  const k = d + 1, XtX = Array.from({ length: k }, () => Array(k).fill(0)), Xty = Array(k).fill(0);
  X.forEach((row, i) => { const w = rows[i].w; for (let a = 0; a < k; a++) { Xty[a] += w * row[a] * rows[i].y; for (let b = 0; b < k; b++) XtX[a][b] += w * row[a] * row[b]; } });
  for (let a = 1; a < k; a++) XtX[a][a] += lambda;      // no penalty on the bias term
  return { w: solve(XtX, Xty), mean, std };
}
const raw = (m, x) => m.w[0] + x.reduce((s, v, j) => s + m.w[j + 1] * ((v - m.mean[j]) / m.std[j]), 0);
const clamp = (v) => Math.min(MAX, Math.max(MIN, v));

let cached = null;
async function train() {
  const real = await Product.findAll({ where: { commissionManual: true } });
  const rows = synthetic();
  real.forEach((p) => { for (let i = 0; i < 10; i++) rows.push({ x: features(p), y: clamp(p.commissionPct), w: 1 }); }); // real decisions count 10x
  const m = fit(rows);
  const preds = rows.map((r) => clamp(raw(m, r.x)));
  const avg = rows.reduce((s, r) => s + r.y, 0) / rows.length;
  const mae = rows.reduce((s, r, i) => s + Math.abs(r.y - preds[i]), 0) / rows.length;
  const r2 = 1 - rows.reduce((s, r, i) => s + (r.y - preds[i]) ** 2, 0) / rows.reduce((s, r) => s + (r.y - avg) ** 2, 0);
  const meta = { trainedAt: new Date().toISOString(), samples: rows.length, realExamples: real.length, mae: +mae.toFixed(2), r2: +r2.toFixed(3) };
  await MLModel.upsert({ name: "commission", weights: m, meta });
  cached = { m, meta };
  return meta;
}
async function load() {
  if (cached) return cached;
  const row = await MLModel.findOne({ where: { name: "commission" } });
  if (row) return (cached = { m: row.weights, meta: row.meta });
  await train();
  return cached;
}
// Predict commission % for an item (rounded to 0.5)
async function predict(p) {
  const { m } = await load();
  return Math.round(clamp(raw(m, features(p))) * 2) / 2;
}
const info = async () => (await load()).meta;
module.exports = { predict, train, info };

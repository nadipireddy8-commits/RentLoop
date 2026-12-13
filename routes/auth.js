// Sign up / login (email+password and Google) and profile
const router = require("express").Router();
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { OAuth2Client } = require("google-auth-library");
const { User } = require("../models");
const { HttpError, wrap, auth, cleanPhone } = require("../middleware");

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const DUMMY_HASH = bcrypt.hashSync("dummy-password-1", 10); // keeps login timing equal for unknown emails
const google = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

const token = (u) => jwt.sign({ id: u.id, role: u.role }, process.env.JWT_SECRET, { expiresIn: "7d" });
const isAdminEmail = (e) => (process.env.ADMIN_EMAILS || "").toLowerCase().split(",").map((s) => s.trim()).includes(e);
const session = (u) => ({ token: token(u), user: u.toJSON() });

// People listed in ADMIN_EMAILS become admin automatically
async function ensureRole(u) {
  if (isAdminEmail(u.email) && u.role !== "admin") await u.update({ role: "admin" });
  return u;
}

router.post("/register", wrap(async (req, res) => {
  const name = String(req.body.name || "").trim();
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");
  if (name.length < 2 || name.length > 50) throw new HttpError(400, "Name must be 2-50 characters");
  if (!EMAIL_RE.test(email)) throw new HttpError(400, "Enter a valid email address");
  if (password.length < 8 || password.length > 72 || !/[A-Za-z]/.test(password) || !/\d/.test(password))
    throw new HttpError(400, "Password needs 8+ characters with letters and numbers");
  if (await User.findOne({ where: { email } })) throw new HttpError(409, "This email is already registered. Please login.");
  const u = await ensureRole(await User.create({ name, email, passwordHash: await bcrypt.hash(password, 10) }));
  res.status(201).json(session(u));
}));

router.post("/login", wrap(async (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");
  const u = await User.findOne({ where: { email } });
  const ok = await bcrypt.compare(password, (u && u.passwordHash) || DUMMY_HASH);
  if (!u || !u.passwordHash || !ok) throw new HttpError(401, "Invalid email or password");
  res.json(session(await ensureRole(u)));
}));

// Google sign-in: the browser sends a Google ID token, we verify it with Google
router.post("/google", wrap(async (req, res) => {
  if (!process.env.GOOGLE_CLIENT_ID) throw new HttpError(503, "Google sign-in is not configured");
  let p;
  try {
    p = (await google.verifyIdToken({ idToken: String(req.body.credential || ""), audience: process.env.GOOGLE_CLIENT_ID })).getPayload();
  } catch { throw new HttpError(401, "Google sign-in failed. Please try again."); }
  if (!p.email || !p.email_verified) throw new HttpError(401, "Your Google email is not verified");
  const email = p.email.toLowerCase();
  let u = (await User.findOne({ where: { googleId: p.sub } })) || (await User.findOne({ where: { email } }));
  if (u) await u.update({ googleId: p.sub, picture: p.picture || u.picture, name: u.name || p.name });
  else u = await User.create({ name: p.name, email, googleId: p.sub, picture: p.picture });
  res.json(session(await ensureRole(u)));
}));

router.get("/me", auth, wrap(async (req, res) => {
  const u = await User.findByPk(req.user.id);
  if (!u) throw new HttpError(401, "Please login again");
  res.json(u);
}));

router.put("/me", auth, wrap(async (req, res) => {
  const u = await User.findByPk(req.user.id);
  const data = {};
  if (req.body.phone !== undefined) {
    data.phone = cleanPhone(req.body.phone);
    if (!data.phone) throw new HttpError(400, "Enter a valid 10-digit mobile number");
  }
  if (req.body.name) data.name = String(req.body.name).trim().slice(0, 50);
  res.json(await u.update(data));
}));

module.exports = router;

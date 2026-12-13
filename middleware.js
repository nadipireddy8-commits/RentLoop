// Shared helpers: login check, admin check, error handling
const jwt = require("jsonwebtoken");
const { User } = require("./models");

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
// lets us use async/await in routes without try/catch everywhere
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function readToken(req) {
  const [type, token] = (req.headers.authorization || "").split(" ");
  if (type !== "Bearer" || !token) return null;
  try { return jwt.verify(token, process.env.JWT_SECRET); } catch { return null; }
}
const auth = (req, res, next) => {
  const u = readToken(req);
  if (!u) return res.status(401).json({ message: "Please login to continue" });
  req.user = u; next();
};
// Admin is checked against the database, so removing admin rights works immediately
const admin = wrap(async (req, res, next) => {
  const u = await User.findByPk(req.user.id);
  if (!u || u.role !== "admin") throw new HttpError(403, "Admin access required");
  next();
});

// Indian mobile: accepts 9876543210, +919876543210, 09876543210
function cleanPhone(p) {
  const d = String(p || "").replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "");
  return /^[6-9]\d{9}$/.test(d) ? d : null;
}
module.exports = { HttpError, wrap, auth, admin, cleanPhone };

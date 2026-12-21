/**
 * Password hashing + JWT session tokens for the portal.
 * Credentials come from env (JWT_SECRET). A stable dev secret is used
 * only when NODE_ENV !== 'production' so local development works.
 */
const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");

const SECRET =
  process.env.JWT_SECRET ||
  (process.env.NODE_ENV === "production"
    ? (function () { throw new Error("JWT_SECRET must be set in production"); })()
    : "dev-portal-secret-djavalanche");

function hashPassword(password) {
  return bcrypt.hashSync(password, 10);
}

function verifyPassword(password, hash) {
  return bcrypt.compareSync(password || "", hash || "");
}

function signToken(user, ttl) {
  return jwt.sign(
    { sub: user.id, email: user.email, role: user.role, name: user.name },
    SECRET,
    { expiresIn: ttl || "30d" }
  );
}

function verifyToken(token) {
  try {
    return jwt.verify(token, SECRET);
  } catch (e) {
    return null;
  }
}

function extractBearer(req) {
  const h = req.headers.authorization || "";
  if (h.startsWith("Bearer ")) return h.slice(7).trim();
  return null;
}

module.exports = { hashPassword, verifyPassword, signToken, verifyToken, extractBearer, randomToken: () => crypto.randomBytes(24).toString("hex") };

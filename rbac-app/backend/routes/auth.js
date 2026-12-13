const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { authenticate } = require("../middleware/auth");
const { fail, detail, notAllowedFields, userView } = require("../utils/http");

const router = express.Router();
const ACCESS_TTL = Number(process.env.ACCESS_TOKEN_TTL || 3600);
const PASSWORD_RE = /^(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;

// A1. POST /auth/tokens - Đăng nhập
router.post("/auth/tokens", async (req, res) => {
  const { grantType, email, password } = req.body || {};
  const details = [];
  if (grantType !== "password") details.push(detail("grantType", "UNSUPPORTED", "grantType phải là 'password'."));
  if (!email) details.push(detail("email", "REQUIRED", "Thiếu email."));
  if (!password) details.push(detail("password", "REQUIRED", "Thiếu mật khẩu."));
  if (details.length) return fail(res, 400, "VALIDATION_ERROR", "Dữ liệu đầu vào không hợp lệ.", details);

  // Tài khoản deleted coi như không tồn tại (BR-08)
  const user = await User.findOne({ email: String(email).trim().toLowerCase(), status: { $ne: "deleted" } })
    .select("+passwordHash");
  const ok = user && (await bcrypt.compare(String(password), user.passwordHash));
  // Sai email hay sai mật khẩu đều trả CÙNG một thông điệp (chống dò email)
  if (!ok) return fail(res, 401, "INVALID_CREDENTIALS", "Email hoặc mật khẩu không đúng.");
  if (user.status === "locked") return fail(res, 403, "ACCOUNT_LOCKED", "Tài khoản đã bị khóa.");

  user.lastLoginAt = new Date();
  await user.save();

  // Payload chỉ chứa sub - KHÔNG nhúng quyền vào token (BR-07)
  const accessToken = jwt.sign({ sub: String(user._id) }, process.env.JWT_SECRET, { expiresIn: ACCESS_TTL });
  res.set("Cache-Control", "no-store");
  res.json({ tokenType: "Bearer", accessToken, expiresIn: ACCESS_TTL });
});

// M1. GET /me - Hồ sơ + vai trò + quyền hiệu lực
router.get("/me", authenticate, (req, res) => {
  res.json({ ...userView(req.user), permissions: [...req.permissions].sort() });
});

// [Mở rộng] PATCH /me - tự sửa họ tên, số điện thoại (không đổi email/status/roles)
router.patch("/me", authenticate, async (req, res) => {
  const body = req.body || {};
  const details = notAllowedFields(body, ["fullName", "phone"]);
  if (details.length) return fail(res, 400, "VALIDATION_ERROR", "Dữ liệu đầu vào không hợp lệ.", details);
  for (const k of ["fullName", "phone"]) if (k in body) req.user[k] = body[k];
  await req.user.save(); // lỗi validation -> error handler trả 400
  res.json({ ...userView(req.user), permissions: [...req.permissions].sort() });
});

// [Mở rộng] PUT /me/password - đổi mật khẩu của chính mình
router.put("/me/password", authenticate, async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  const details = notAllowedFields(req.body, ["currentPassword", "newPassword"]);
  if (!currentPassword) details.push(detail("currentPassword", "REQUIRED", "Thiếu mật khẩu hiện tại."));
  if (typeof newPassword !== "string" || !PASSWORD_RE.test(newPassword))
    details.push(detail("newPassword", "WEAK_PASSWORD", "Mật khẩu tối thiểu 8 ký tự, có chữ hoa, chữ số và ký tự đặc biệt."));
  if (details.length) return fail(res, 400, "VALIDATION_ERROR", "Dữ liệu đầu vào không hợp lệ.", details);

  const user = await User.findById(req.user._id).select("+passwordHash");
  if (!(await bcrypt.compare(String(currentPassword), user.passwordHash)))
    return fail(res, 400, "VALIDATION_ERROR", "Dữ liệu đầu vào không hợp lệ.",
      [detail("currentPassword", "INVALID_VALUE", "Mật khẩu hiện tại không đúng.")]);
  user.passwordHash = await bcrypt.hash(newPassword, 10);
  await user.save();
  res.status(204).end();
});

module.exports = router;

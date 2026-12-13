const express = require("express");
const Role = require("../models/Role");
const User = require("../models/User");
const Permission = require("../models/Permission");
const { authenticate, requirePermission } = require("../middleware/auth");
const { loadRole } = require("../middleware/load");
const { missingPermissions, countUsers } = require("../utils/rbac");
const {
  fail, detail, notAllowedFields, parsePaging, parseSort, escapeRegex,
  pageMeta, roleView, userView, permissionView,
} = require("../utils/http");

const router = express.Router();
router.use(authenticate);

// Kiểm tra mảng mã quyền: đúng kiểu và tồn tại trong danh mục
async function checkPermissionList(perms) {
  if (!Array.isArray(perms) || !perms.every((p) => typeof p === "string"))
    return { status: 400, code: "VALIDATION_ERROR",
      details: [detail("permissions", "INVALID_TYPE", "permissions phải là mảng mã quyền.")] };
  const known = new Set((await Permission.find({ code: { $in: perms } })).map((p) => p.code));
  const unknown = perms.filter((p) => !known.has(p));
  if (unknown.length)
    return { status: 400, code: "PERMISSION_NOT_FOUND",
      details: unknown.map((p) => detail("permissions", "NOT_FOUND", `Quyền '${p}' không tồn tại.`)) };
  return null;
}

const sendCheckError = (res, e) =>
  fail(res, e.status, e.code, e.code === "PERMISSION_NOT_FOUND"
    ? "Danh sách quyền có mã không tồn tại." : "Dữ liệu đầu vào không hợp lệ.", e.details);

// R1. GET /roles
router.get("/", requirePermission("roles:read"), async (req, res) => {
  const q = req.query;
  const details = [];
  const { page, limit } = parsePaging(q, details);
  const sort = parseSort(q.sort || "name", ["name", "code", "createdAt"], details);
  if (details.length) return fail(res, 400, "INVALID_QUERY_PARAMETER", "Tham số truy vấn không hợp lệ.", details);

  const filter = {};
  if (q.q && String(q.q).trim()) {
    const re = { $regex: escapeRegex(String(q.q).trim()), $options: "i" };
    filter.$or = [{ name: re }, { code: re }];
  }
  const [roles, totalItems] = await Promise.all([
    Role.find(filter).sort({ ...sort, _id: 1 }).skip((page - 1) * limit).limit(limit),
    Role.countDocuments(filter),
  ]);
  const counts = await Promise.all(roles.map((r) => countUsers(r._id)));
  res.json({ data: roles.map((r, i) => roleView(r, counts[i])), meta: pageMeta(page, limit, totalItems) });
});

// R2. POST /roles
router.post("/", requirePermission("roles:create"), async (req, res) => {
  const body = req.body || {};
  const details = notAllowedFields(body, ["code", "name", "description", "permissions"]);
  const perms = body.permissions === undefined ? [] : body.permissions;
  const draft = new Role({ code: body.code, name: body.name, description: body.description ?? null });
  try {
    await draft.validate(["code", "name"]);
  } catch (err) {
    if (err.name !== "ValidationError") throw err;
    details.push(...Object.values(err.errors).map((e) =>
      detail(e.path, e.kind === "required" ? "REQUIRED" : "INVALID_VALUE", e.message)));
  }
  if (details.length) return fail(res, 400, "VALIDATION_ERROR", "Dữ liệu đầu vào không hợp lệ.", details);

  const bad = await checkPermissionList(perms);
  if (bad) return sendCheckError(res, bad);
  const missing = missingPermissions(perms, req.permissions);
  if (missing.length)
    return fail(res, 403, "PRIVILEGE_ESCALATION", `Không thể cấp quyền bạn không có: ${missing.join(", ")}.`);
  if (await Role.exists({ code: draft.code }))
    return fail(res, 409, "ROLE_CODE_EXISTS", "Mã vai trò đã tồn tại.");

  draft.permissions = [...new Set(perms)];
  const role = await draft.save();
  res.status(201).location(`${req.baseUrl}/${role._id}`).json(roleView(role, 0));
});

// R3. GET /roles/:roleId
router.get("/:roleId", requirePermission("roles:read"), loadRole, async (req, res) => {
  res.json(roleView(req.role, await countUsers(req.role._id)));
});

// R4. PATCH /roles/:roleId - chỉ name, description
router.patch("/:roleId", requirePermission("roles:update"), loadRole, async (req, res) => {
  const body = req.body || {};
  const role = req.role;
  const details = notAllowedFields(body, ["name", "description"]);
  if (details.length) return fail(res, 400, "VALIDATION_ERROR", "Dữ liệu đầu vào không hợp lệ.", details);
  if ("name" in body) role.name = body.name;
  if ("description" in body) role.description = body.description;
  await role.save(); // lỗi validation -> error handler trả 400
  res.json(roleView(role, await countUsers(role._id)));
});

// R5. DELETE /roles/:roleId
router.delete("/:roleId", requirePermission("roles:delete"), loadRole, async (req, res) => {
  if (req.role.isSystem)
    return fail(res, 409, "SYSTEM_ROLE_PROTECTED", "Không thể xóa vai trò hệ thống.");
  const n = await countUsers(req.role._id);
  if (n > 0)
    return fail(res, 409, "ROLE_IN_USE", `Vai trò đang được gán cho ${n} người dùng, hãy gỡ trước khi xóa.`);
  await req.role.deleteOne();
  res.status(204).end();
});

// RP1. GET /roles/:roleId/permissions
router.get("/:roleId/permissions", requirePermission("roles:read"), loadRole, async (req, res) => {
  const perms = await Permission.find({ code: { $in: req.role.permissions } }).sort({ resource: 1, code: 1 });
  res.json({ data: perms.map(permissionView), meta: { totalItems: perms.length } });
});

// RP2. PUT /roles/:roleId/permissions - thay TOÀN BỘ bộ quyền
router.put("/:roleId/permissions", requirePermission("roles:update"), loadRole, async (req, res) => {
  const body = req.body || {};
  const role = req.role;
  const details = notAllowedFields(body, ["permissions"]);
  if (body.permissions === undefined)
    details.push(detail("permissions", "REQUIRED", "Thiếu danh sách permissions."));
  if (details.length) return fail(res, 400, "VALIDATION_ERROR", "Dữ liệu đầu vào không hợp lệ.", details);

  const bad = await checkPermissionList(body.permissions);
  if (bad) return sendCheckError(res, bad);
  if (role.isSystem)
    return fail(res, 409, "SYSTEM_ROLE_PROTECTED", "Không thể đổi bộ quyền của vai trò hệ thống.");

  // Chống leo thang trên PHẦN THAY ĐỔI: quyền thêm vào và quyền bị bớt đi
  const next = [...new Set(body.permissions)];
  const added = next.filter((p) => !role.permissions.includes(p));
  const removed = role.permissions.filter((p) => !next.includes(p));
  const missing = missingPermissions([...added, ...removed], req.permissions);
  if (missing.length)
    return fail(res, 403, "PRIVILEGE_ESCALATION", `Không thể thêm/bớt quyền bạn không có: ${missing.join(", ")}.`);

  role.permissions = next;
  await role.save();
  res.json(roleView(role, await countUsers(role._id)));
});

// [Mở rộng] GET /roles/:roleId/users - người dùng đang mang vai trò
router.get("/:roleId/users", requirePermission("roles:read", "users:read"), loadRole, async (req, res) => {
  const details = [];
  const { page, limit } = parsePaging(req.query, details);
  if (details.length) return fail(res, 400, "INVALID_QUERY_PARAMETER", "Tham số truy vấn không hợp lệ.", details);
  const filter = { roles: req.role._id, status: { $ne: "deleted" } };
  const [items, totalItems] = await Promise.all([
    User.find(filter).sort({ fullName: 1, _id: 1 }).skip((page - 1) * limit).limit(limit).populate("roles"),
    User.countDocuments(filter),
  ]);
  res.json({ data: items.map(userView), meta: pageMeta(page, limit, totalItems) });
});

module.exports = router;

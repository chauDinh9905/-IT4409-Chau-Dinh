const Role = require("../models/Role");
const User = require("../models/User");

// Những quyền trong danh sách mà người gọi KHÔNG có (dùng chống leo thang đặc quyền - BR-02)
const missingPermissions = (codes, myPermissions) =>
  [...new Set(codes)].filter((c) => !myPermissions.has(c));

const SUPER_ADMIN_CODE = "super-admin";

// role có phải vai trò super-admin không (dùng cho BR-04, không dùng để phân quyền)
const isSuperAdminRole = (role) => Boolean(role) && role.code === SUPER_ADMIN_CODE;

// user có phải super-admin active cuối cùng không (BR-04)
async function isLastSuperAdmin(user) {
  if (user.status !== "active") return false; // user không active thì không làm giảm số super-admin active
  const sa = await Role.findOne({ code: SUPER_ADMIN_CODE });
  if (!sa || !user.roles.some((r) => String(r._id || r) === String(sa._id))) return false;
  const others = await User.countDocuments({ _id: { $ne: user._id }, status: "active", roles: sa._id });
  return others === 0;
}

// Số người dùng (chưa bị xóa) đang mang vai trò
const countUsers = (roleId) => User.countDocuments({ roles: roleId, status: { $ne: "deleted" } });

module.exports = { missingPermissions, isSuperAdminRole, isLastSuperAdmin, countUsers };

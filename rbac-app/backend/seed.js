require("dotenv").config({ quiet: true });
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const Permission = require("./models/Permission");
const Role = require("./models/Role");
const User = require("./models/User");

const PERMISSIONS = [
  ["users:read", "Xem danh sách và chi tiết người dùng"],
  ["users:create", "Tạo người dùng"],
  ["users:update", "Sửa thông tin, khóa/mở khóa người dùng"],
  ["users:delete", "Xóa người dùng"],
  ["roles:read", "Xem vai trò và quyền của vai trò"],
  ["roles:create", "Tạo vai trò"],
  ["roles:update", "Sửa vai trò, thay bộ quyền của vai trò"],
  ["roles:delete", "Xóa vai trò"],
  ["roles:assign", "Gán / gỡ vai trò cho người dùng"],
  ["permissions:read", "Xem danh mục quyền"],
].map(([code, description]) => ({ code, resource: code.split(":")[0], action: code.split(":")[1], description }));

// Ma trận quyền mục II.1.5
const ROLES = [
  { code: "super-admin", name: "Quản trị viên tối cao", isSystem: true,
    description: "Toàn quyền hệ thống", permissions: PERMISSIONS.map((p) => p.code) },
  { code: "user-manager", name: "Quản lý người dùng", isSystem: true,
    description: "Quản lý tài khoản và gán vai trò",
    permissions: ["users:read", "users:create", "users:update", "roles:read", "roles:assign", "permissions:read"] },
  { code: "auditor", name: "Kiểm toán viên", isSystem: true,
    description: "Chỉ xem", permissions: ["users:read", "roles:read", "permissions:read"] },
  { code: "member", name: "Thành viên", isSystem: true, description: "Người dùng thông thường", permissions: [] },
  // Vai trò tự tạo (không phải hệ thống) - yêu cầu "Dữ liệu tối thiểu"
  { code: "tro-giang", name: "Trợ giảng", isSystem: false,
    description: "Hỗ trợ xem danh sách người dùng", permissions: ["users:read", "roles:read"] },
];

// ===================== DỮ LIỆU THẬT - SỬA TRƯỚC KHI SEED =====================
// Bản thân ở vị trí đầu tiên (super-admin). Đặt trong .env để không lộ mật khẩu lên Git.
const OWNER = {
  email: process.env.SEED_OWNER_EMAIL || "<MSSV>@sis.hust.edu.vn",
  fullName: process.env.SEED_OWNER_NAME || "Đinh Thị Diệu Châu",
  phone: process.env.SEED_OWNER_PHONE || null,
  password: process.env.SEED_OWNER_PASSWORD || "Admin@2026",
  roles: ["super-admin"],
};

// TODO: thay bằng họ tên / email THẬT của thành viên nhóm BTL và các bạn ngồi xung quanh
const PEOPLE = [
  { email: "thanhvien1@sis.hust.edu.vn", fullName: "Nguyễn Văn An", phone: "+84912345678", roles: ["user-manager"] },
  { email: "thanhvien2@sis.hust.edu.vn", fullName: "Trần Thị Bình", roles: ["auditor"] },
  { email: "banbencanh1@sis.hust.edu.vn", fullName: "Lê Văn Cường", roles: ["member"] },
  { email: "banbencanh2@sis.hust.edu.vn", fullName: "Phạm Thị Dung", roles: ["member", "tro-giang"] },
  { email: "banbencanh3@sis.hust.edu.vn", fullName: "Hoàng Minh Đức", roles: ["member"] },
  { email: "an.nguyen@sis.hust.edu.vn", fullName: "Nguyễn Thị Hà", roles: ["member"] },
].map((u) => ({ ...u, password: process.env.SEED_DEFAULT_PASSWORD || "Init@2026" }));

// 4 tài khoản riêng cho giảng viên kiểm tra (mục 1.2 báo cáo) - cũng dùng cho Postman
const GV_PASSWORD = process.env.SEED_GV_PASSWORD || "Gv@It4409";
const TEACHER = [
  { email: "gv.admin@it4409.test", fullName: "GV Super Admin", roles: ["super-admin"] },
  { email: "gv.manager@it4409.test", fullName: "GV User Manager", roles: ["user-manager"] },
  { email: "gv.auditor@it4409.test", fullName: "GV Auditor", roles: ["auditor"] },
  { email: "gv.member@it4409.test", fullName: "GV Member", roles: ["member"] },
].map((u) => ({ ...u, password: GV_PASSWORD }));
// ============================================================================

const USERS = [OWNER, ...PEOPLE, ...TEACHER];

async function main() {
  await mongoose.connect(process.env.MONGODB_URI);
  await Promise.all([Permission.deleteMany({}), Role.deleteMany({}), User.deleteMany({})]);
  await Promise.all([Permission.init(), Role.init(), User.init()]); // tạo unique index

  await Permission.insertMany(PERMISSIONS);
  const roles = await Role.insertMany(ROLES);
  const roleId = Object.fromEntries(roles.map((r) => [r.code, r._id]));

  // Tạo tuần tự để createdAt tăng dần -> bản thân luôn ở đầu khi sort=createdAt
  for (const u of USERS) {
    await User.create({
      email: u.email,
      fullName: u.fullName,
      phone: u.phone ?? null,
      passwordHash: await bcrypt.hash(u.password, 10),
      roles: u.roles.map((code) => roleId[code]),
    });
  }
  console.log(`Đã tạo ${PERMISSIONS.length} quyền, ${roles.length} vai trò, ${USERS.length} người dùng.`);
  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error("Seed lỗi:", err.message);
  await mongoose.disconnect();
  process.exit(1);
});

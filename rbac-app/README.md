# IT4409 – Ex3 Fullstack RBAC

Ứng dụng quản lý người dùng và phân quyền theo vai trò (RBAC): Backend Express 5 + MongoDB, Frontend React (CDN) + Axios.

```
rbac-app/
├── backend/    API /api/v1 (Express, Mongoose, JWT)
├── frontend/   index.html (React 18 + Axios qua CDN)
└── postman/    Collection T01–T24
```

---

## HƯỚNG DẪN LÀM TỪ ĐẦU ĐẾN NỘP BÀI

### 1. Đưa mã nguồn vào repo

```bash
git clone https://github.com/chauDinh9905/-IT4409-Chau-Dinh.git
cd -IT4409-Chau-Dinh
# chép thư mục rbac-app/ (giải nén từ file zip) vào gốc repo
```

Không chép `node_modules/` và không tạo `.env` trong thư mục được commit (đã có `.gitignore`).

### 2. MongoDB Atlas

1. Tạo cluster **M0 (Free)**.
2. *Database Access* → Add user: username = MSSV, password = MSSV.
3. *Network Access* → Add IP Address → `0.0.0.0/0` (Render Free không có IP cố định).
4. *Connect → Drivers* → copy chuỗi `mongodb+srv://...`, chèn tên database `it4409_rbac` trước dấu `?`.

### 3. Chạy local và commit theo từng bước

```bash
cd rbac-app/backend
cp .env.example .env        # điền MONGODB_URI, JWT_SECRET, SEED_OWNER_EMAIL (MSSV), mật khẩu...
npm install
```

Tạo JWT_SECRET: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`

**Sửa dữ liệu thật trong `seed.js`** (mảng `PEOPLE`): họ tên + email thật của thành viên nhóm BTL (≥ 1 `user-manager`, ≥ 1 `auditor`) và các bạn ngồi xung quanh (`member`). Giữ ít nhất 1 người mang vai trò tự tạo `tro-giang` (cần cho test T21).

```bash
npm run seed     # XÓA và tạo lại dữ liệu của 3 collection
npm run dev      # http://localhost:3001
```

Frontend: mở `rbac-app/frontend/index.html` bằng **VS Code Live Server** (http://127.0.0.1:5500), không mở bằng `file://`.

Đề yêu cầu ≥ 10 commit có nội dung. Hãy đọc hiểu và commit theo đúng thứ tự bạn tự kiểm tra từng phần, ví dụ:

| # | Thêm các file | Thông điệp gợi ý |
|---|---|---|
| 1 | `.gitignore`, `backend/package*.json`, `.env.example` | `Khởi tạo backend RBAC` |
| 2 | `backend/models/*` | `Thêm model Permission, Role, User` |
| 3 | `backend/utils/http.js`, `backend/server.js` | `Server, CORS, error handler chung` |
| 4 | `backend/seed.js` | `Seed quyền, vai trò, dữ liệu tối thiểu` |
| 5 | `backend/middleware/auth.js`, `backend/routes/auth.js` | `Đăng nhập POST /auth/tokens, GET /me` |
| 6 | `backend/middleware/load.js`, `backend/utils/rbac.js`, `backend/routes/users.js` | `CRUD người dùng, gán/gỡ vai trò` |
| 7 | `backend/routes/roles.js`, `backend/routes/permissions.js` | `CRUD vai trò, thay bộ quyền, danh mục quyền` |
| 8 | `postman/*` | `Postman collection T01–T24` |
| 9 | `frontend/index.html` | `Frontend React: đăng nhập, người dùng, vai trò` |
| 10 | sửa `ONLINE_API` | `Cấu hình URL backend online` |

Mỗi bước chạy thử trước khi commit (Postman cho backend, trình duyệt cho frontend). Ghi giờ và khó khăn thật vào mục 3.1 của báo cáo.

### 4. Triển khai Backend lên Render

1. render.com → **New → Web Service** → kết nối GitHub, chọn repo, nhánh `main`.
2. Root Directory: `rbac-app/backend` · Build: `npm install` · Start: `npm start` · Instance: Free · Health Check Path: `/healthz`.
3. Environment: `MONGODB_URI`, `JWT_SECRET` (giá trị mới, khác local), `ACCESS_TOKEN_TTL=3600`, `CORS_ORIGINS=https://chaudinh9905.github.io` (không có `/` cuối, không có đường dẫn).
4. Deploy, mở `https://<service>.onrender.com/healthz` → `{"status":"ok"}`.

### 5. Triển khai Frontend lên GitHub Pages

1. Sửa dòng 84 `frontend/index.html`: `ONLINE_API = "https://<service>.onrender.com/api/v1"`, commit, push.
2. GitHub → Settings → Pages → *Deploy from a branch* → `main` / `(root)`.
3. Mở `https://chaudinh9905.github.io/-IT4409-Chau-Dinh/rbac-app/frontend/`.

### 6. Kiểm thử bằng Postman

Import `postman/IT4409-Ex3-RBAC.postman_collection.json` → tab *Variables* đổi `baseUrl` thành `https://<service>.onrender.com/api/v1` → **Run collection** (chạy đúng thứ tự). Chụp màn hình kết quả (ảnh S15), điền bảng 7.1.

Collection tự tạo user mới mỗi lần chạy nên chạy lại được nhiều lần. Bước S1–S4 đăng nhập 4 tài khoản `gv.*` (mật khẩu `Gv@It4409`, đổi trong biến `gvPassword` nếu bạn đổi `SEED_GV_PASSWORD`).

### 7. Hoàn thiện báo cáo

Các chỗ còn **nền vàng** trong báo cáo cần thông tin chỉ bạn có: MSSV, lớp, giảng viên, URL Render, commit hash, nhật ký, `git log`, số liệu đo (5.5), sự cố triển khai thật (5.4), kết quả Postman, ảnh S00–S19, tự chấm (10.1), bài học (10.2).

- Line numbers trong báo cáo (vd. `routes/users.js:165`) khớp với mã nguồn hiện tại. Nếu bạn sửa code, kiểm tra lại.
- Permalink: mở file trên GitHub → bấm số dòng → `...` → *Copy permalink*.
- Ảnh: chụp trên bản online, thấy thanh địa chỉ; che mật khẩu, chuỗi kết nối, token.
- Ảnh S17: tạm thêm `console.log([...req.permissions])` vào `middleware/auth.js` trước `next()` của `requirePermission`, chụp log, rồi xóa.
- Cuối cùng: chuột phải vào Mục lục → *Update Field* → *Update entire table*, xuất PDF tên `MSSV_HoTen_Ex4_RBAC.pdf`.

### 8. Ôn vấn đáp

Đọc kỹ các file sau, đủ để tự giải thích: `middleware/auth.js`, `utils/rbac.js`, handler `PUT/DELETE /users/:userId/roles/:roleId`, `PUT /roles/:roleId/permissions`, interceptor Axios và `RoleAssignModal` (Promise.allSettled).

const express = require("express");
const Permission = require("../models/Permission");
const { authenticate, requirePermission } = require("../middleware/auth");
const { permissionView } = require("../utils/http");

const router = express.Router();

// P1. GET /permissions?resource=users - danh mục quyền (chỉ đọc)
// Express tự sinh ETag cho res.json và trả 304 khi If-None-Match khớp (mở rộng ETag/304)
router.get("/", authenticate, requirePermission("permissions:read"), async (req, res) => {
  const filter = {};
  if (req.query.resource) filter.resource = String(req.query.resource);
  const perms = await Permission.find(filter).sort({ resource: 1, code: 1 });
  res.set("Cache-Control", "private, no-cache");
  res.json({ data: perms.map(permissionView), meta: { totalItems: perms.length } });
});

module.exports = router;

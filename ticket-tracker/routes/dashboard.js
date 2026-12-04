const express = require("express");
const dashboard = require("../controllers/dashboardController");
const tickets = require("../controllers/ticketController");
const { requireStaff } = require("../middleware/auth");

const router = express.Router();

// staff only
router.get("/dashboard", requireStaff, dashboard.page);
router.get("/export.csv", requireStaff, tickets.exportCsv);

// api for dashboard.js
router.get("/api/tickets", requireStaff, dashboard.apiList);
router.patch("/api/tickets/:number/status", requireStaff, dashboard.apiStatus);

module.exports = router;

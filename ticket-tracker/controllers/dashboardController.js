const Ticket = require("../models/Ticket");
const { changeStatus } = require("./ticketController");
const { queryText } = require("../utils/helpers");

// GET /dashboard (table gets loaded by dashboard.js)
exports.page = async (req, res) => {
  const counts = await Ticket.countByStatus();
  counts.overdue = await Ticket.countDocuments(Ticket.overdueFilter());

  // bar chart
  const byCategory = await Ticket.aggregate([
    { $match: { status: { $ne: "closed" } } },
    { $group: { _id: "$category", count: { $sum: 1 } } },
  ]);
  const categoryCounts = Ticket.CATEGORIES.map((name) => {
    const row = byCategory.find((r) => r._id === name);
    return { name, count: row ? row.count : 0 };
  });
  const maxCategory = Math.max(1, ...categoryCounts.map((c) => c.count));

  res.render("dashboard.njk", { title: "Dashboard", counts, categoryCounts, maxCategory });
};

// GET /api/tickets
exports.apiList = async (req, res) => {
  const filter = {};
  const status = queryText(req.query.status);
  const category = queryText(req.query.category);
  if (Ticket.STATUSES.includes(status)) filter.status = status;
  if (Ticket.CATEGORIES.includes(category)) filter.category = category;

  const tickets = await Ticket.find(filter).sort({ updatedAt: -1 }).limit(100);
  const counts = await Ticket.countByStatus();
  counts.overdue = await Ticket.countDocuments(Ticket.overdueFilter());

  res.json({ tickets: tickets.map((t) => t.toSummary()), counts });
};

// PATCH /api/tickets/:number/status
exports.apiStatus = async (req, res) => {
  const number = Number(req.params.number);
  const ticket = Number.isInteger(number) ? await Ticket.findOne({ number }) : null;
  if (!ticket) return res.status(404).json({ error: "Ticket not found" });

  const status = req.body && req.body.status;
  if (!Ticket.STATUSES.includes(status)) {
    return res.status(400).json({ error: "Invalid status" });
  }

  await changeStatus(ticket, status, req.session.user);
  res.json({ ok: true, ticket: ticket.toSummary() });
};

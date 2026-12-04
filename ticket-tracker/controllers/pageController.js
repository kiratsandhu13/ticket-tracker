const mongoose = require("mongoose");
const Ticket = require("../models/Ticket");

// GET / home
exports.home = async (req, res) => {
  const user = req.session.user;
  if (!user) return res.render("home.njk", { title: "Welcome" });

  // staff see all, users only theirs
  const match = user.role === "staff" ? {} : { createdBy: new mongoose.Types.ObjectId(user.id) };

  const counts = await Ticket.countByStatus(match);
  const latest = await Ticket.find(match).sort({ updatedAt: -1 }).limit(5).lean();

  res.render("home.njk", { title: "Home", counts, tickets: latest });
};

// save dark/light mode in session
exports.setTheme = (req, res) => {
  const theme = req.body && req.body.theme === "dark" ? "dark" : "light";
  req.session.theme = theme;
  res.json({ ok: true, theme });
};

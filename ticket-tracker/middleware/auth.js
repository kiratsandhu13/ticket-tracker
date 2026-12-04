// auth middleware

function isApi(req) {
  return req.originalUrl.startsWith("/api/");
}

// must be logged in
function requireLogin(req, res, next) {
  if (req.session.user) return next();
  if (isApi(req)) return res.status(401).json({ error: "Please log in first" });
  // come back here after login
  res.redirect(`/login?next=${encodeURIComponent(req.originalUrl)}`);
}

// staff only
function requireStaff(req, res, next) {
  if (!req.session.user) return requireLogin(req, res, next);
  if (req.session.user.role === "staff") return next();
  if (isApi(req)) return res.status(403).json({ error: "Staff only" });
  res.status(403).render("403.njk", { title: "Access denied" });
}

// for login/register pages
function requireGuest(req, res, next) {
  if (req.session.user) return res.redirect("/");
  next();
}

module.exports = { requireLogin, requireStaff, requireGuest };

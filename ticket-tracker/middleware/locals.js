// session stuff for the templates
module.exports = function setLocals(req, res, next) {
  res.locals.currentUser = req.session.user || null;
  res.locals.recentlyViewed = req.session.recentlyViewed || [];
  res.locals.viewCount = req.session.viewCount || 0;
  res.locals.theme = req.session.theme === "dark" ? "dark" : "light";
  res.locals.currentPath = req.path;

  // flash message (shown once), skip api + ws
  if (!req.path.startsWith("/api/") && !req.path.startsWith("/live")) {
    res.locals.flash = req.session.flash || null;
    delete req.session.flash;
  }
  next();
};

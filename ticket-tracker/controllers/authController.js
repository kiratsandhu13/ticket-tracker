const User = require("../models/User");
const { validationMessages, safeRedirect } = require("../utils/helpers");

// log in (regenerate for session fixation)
function startSession(req, res, next, user, message) {
  // keep theme
  const theme = req.session.theme;

  req.session.regenerate((err) => {
    if (err) return next(err);
    req.session.user = {
      id: user._id.toString(),
      username: user.username,
      displayName: user.displayName,
      role: user.role,
      loginAt: new Date().toISOString(),
    };
    req.session.theme = theme;
    req.session.recentlyViewed = [];
    req.session.viewCount = 0;
    req.session.flash = { type: "success", message };
    req.session.save((err2) => {
      if (err2) return next(err2);
      res.redirect(safeRedirect((req.body || {}).next));
    });
  });
}

// GET /login
exports.showLogin = (req, res) => {
  res.render("auth/login.njk", {
    title: "Log in",
    next: req.query.next || "",
    loggedOut: req.query.loggedOut === "1",
  });
};

// POST /login
exports.login = async (req, res, next) => {
  const body = req.body || {};
  const username = String(body.username || "").trim().toLowerCase();
  const password = String(body.password || "");

  const user = await User.findOne({ username });
  const ok = user && (await user.checkPassword(password));

  if (!ok) {
    // same message for both so you cant guess usernames
    return res.status(401).render("auth/login.njk", {
      title: "Log in",
      error: "Wrong username or password",
      username,
      next: body.next,
    });
  }

  const lastLogin = user.lastLoginAt;
  user.lastLoginAt = new Date();
  user.loginCount += 1;
  await user.save();

  const since = lastLogin ? ` Your last login was ${lastLogin.toLocaleString("en-CA")}.` : "";
  startSession(req, res, next, user, `Welcome back, ${user.displayName}!${since}`);
};

// GET /register
exports.showRegister = (req, res) => {
  res.render("auth/register.njk", { title: "Create account", values: {}, errors: [] });
};

// POST /register
exports.register = async (req, res, next) => {
  const body = req.body || {};
  const username = String(body.username || "");
  const displayName = String(body.displayName || "");
  const password = String(body.password || "");
  const confirm = String(body.confirm || "");
  const values = { username, displayName };
  const errors = [];

  // check password here, mongoose only gets the hash
  if (password.length < 6) errors.push("Password must be at least 6 characters");
  if (password !== confirm) errors.push("Passwords do not match");

  const user = new User({
    username,
    displayName,
    passwordHash: password ? await User.hashPassword(password) : "",
    role: "user", // staff come from seed.js
  });

  // mongoose validation
  const validationError = user.validateSync();
  if (validationError) errors.push(...validationMessages(validationError));

  if (!errors.length && (await User.exists({ username: user.username }))) {
    errors.push("That username is already taken");
  }

  if (errors.length) {
    return res.status(400).render("auth/register.njk", { title: "Create account", values, errors });
  }

  user.lastLoginAt = new Date();
  user.loginCount = 1;
  try {
    await user.save();
  } catch (err) {
    // 11000 = duplicate username
    if (err.code === 11000) {
      return res.status(400).render("auth/register.njk", {
        title: "Create account",
        values,
        errors: ["That username is already taken"],
      });
    }
    throw err;
  }

  startSession(req, res, next, user, `Account created. Welcome, ${user.displayName}!`);
};

// POST /logout
exports.logout = (req, res, next) => {
  req.session.destroy((err) => {
    if (err) return next(err);
    res.clearCookie("tracker.sid");
    res.redirect("/login?loggedOut=1");
  });
};

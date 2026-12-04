const express = require("express");
const auth = require("../controllers/authController");
const { requireGuest, requireLogin } = require("../middleware/auth");

const router = express.Router();

router.get("/login", requireGuest, auth.showLogin);
router.post("/login", requireGuest, auth.login);
router.get("/register", requireGuest, auth.showRegister);
router.post("/register", requireGuest, auth.register);
router.post("/logout", requireLogin, auth.logout);

module.exports = router;

const express = require("express");
const pages = require("../controllers/pageController");

const router = express.Router();

router.get("/", pages.home);
router.post("/api/preferences/theme", pages.setTheme);

module.exports = router;

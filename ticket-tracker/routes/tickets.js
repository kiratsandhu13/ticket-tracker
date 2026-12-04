const express = require("express");
const tickets = require("../controllers/ticketController");
const { requireLogin, requireStaff } = require("../middleware/auth");
const handleUpload = require("../middleware/upload");

const router = express.Router();

// all need login
router.use(requireLogin);

router.get("/", tickets.index);
router.get("/new", tickets.newForm); // must be before /:number
router.post("/", handleUpload, tickets.create);

// findTicket loads the ticket + checks access
router.get("/:number", tickets.findTicket, tickets.show);
router.post("/:number/comments", tickets.findTicket, tickets.addComment);
router.get("/:number/attachment", tickets.findTicket, tickets.downloadAttachment);
router.post("/:number/status", requireStaff, tickets.findTicket, tickets.updateStatus);
router.post("/:number/delete", tickets.findTicket, tickets.destroy);

module.exports = router;

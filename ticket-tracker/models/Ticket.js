const mongoose = require("mongoose");

const STATUSES = ["open", "in progress", "closed"];
const CATEGORIES = ["IT", "Facilities", "Field Maintenance"];
const PRIORITIES = ["low", "medium", "high"];

// how long staff have to reply (minutes). OVERDUE_DEMO=true makes it shorter for testing
const RESPONSE_MINUTES = { high: 60, medium: 8 * 60, low: 24 * 60 };
const demo = process.env.OVERDUE_DEMO === "true";

function limitMs(priority) {
  const minutes = RESPONSE_MINUTES[priority] || RESPONSE_MINUTES.low;
  return (demo ? minutes / 60 : minutes) * 60 * 1000;
}

// overdue = open, no staff comment, older than the limit
function isOverdue(ticket, now = Date.now()) {
  if (!ticket || ticket.status !== "open") return false;
  const staffReplied = (ticket.comments || []).some((c) => c.authorRole === "staff");
  if (staffReplied) return false;
  return now - new Date(ticket.createdAt).getTime() > limitMs(ticket.priority);
}

// same thing as a mongo query
function overdueFilter(now = Date.now()) {
  return {
    status: "open",
    "comments.authorRole": { $ne: "staff" },
    $or: PRIORITIES.map((p) => ({ priority: p, createdAt: { $lt: new Date(now - limitMs(p)) } })),
  };
}

// comments (stored inside the ticket)
const commentSchema = new mongoose.Schema(
  {
    author: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    authorName: { type: String, required: true },
    authorRole: { type: String, default: "user" },
    text: {
      type: String,
      required: [true, "Comment cannot be empty"],
      trim: true,
      maxlength: [1000, "Comment can be at most 1000 characters"],
    },
  },
  { timestamps: true }
);

const ticketSchema = new mongoose.Schema(
  {
    number: { type: Number, required: true, unique: true },
    title: {
      type: String,
      required: [true, "Title is required"],
      trim: true,
      minlength: [3, "Title must be at least 3 characters"],
      maxlength: [100, "Title can be at most 100 characters"],
    },
    category: {
      type: String,
      required: [true, "Category is required"],
      enum: { values: CATEGORIES, message: "Please pick a valid category" },
    },
    priority: {
      type: String,
      required: [true, "Priority is required"],
      enum: { values: PRIORITIES, message: "Please pick a valid priority" },
    },
    description: {
      type: String,
      trim: true,
      default: "",
      maxlength: [2000, "Description can be at most 2000 characters"],
    },
    status: {
      type: String,
      enum: { values: STATUSES, message: "Invalid status" },
      default: "open",
    },
    // file info (the file is in B2 or uploads/)
    attachment: {
      storage: { type: String, enum: ["b2", "local"] },
      key: String,
      name: String,
      size: Number,
      mimetype: String,
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    createdByName: { type: String, required: true },
    comments: [commentSchema],
    // so staff only get alerted once
    overdueAlerted: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// short version for dashboard / websocket
ticketSchema.methods.toSummary = function () {
  return {
    number: this.number,
    title: this.title,
    category: this.category,
    priority: this.priority,
    status: this.status,
    createdBy: String(this.createdBy),
    createdByName: this.createdByName,
    commentCount: this.comments.length,
    overdue: isOverdue(this),
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

// count tickets per status
ticketSchema.statics.countByStatus = async function (match = {}) {
  const rows = await this.aggregate([
    { $match: match },
    { $group: { _id: "$status", count: { $sum: 1 } } },
  ]);
  const counts = { open: 0, "in progress": 0, closed: 0, total: 0 };
  rows.forEach((row) => {
    counts[row._id] = row.count;
    counts.total += row.count;
  });
  return counts;
};

const Ticket = mongoose.model("Ticket", ticketSchema);
Ticket.STATUSES = STATUSES;
Ticket.CATEGORIES = CATEGORIES;
Ticket.PRIORITIES = PRIORITIES;
Ticket.isOverdue = isOverdue;
Ticket.overdueFilter = overdueFilter;

module.exports = Ticket;

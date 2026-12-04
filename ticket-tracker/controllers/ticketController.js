const Ticket = require("../models/Ticket");
const Counter = require("../models/Counter");
const live = require("../live");
const storage = require("../utils/storage");
const { validationMessages, queryText, escapeRegex, csvCell } = require("../utils/helpers");

const PER_PAGE = 10;

function isStaff(user) {
  return user.role === "staff";
}

// staff see all, users only their own
function canView(user, ticket) {
  return isStaff(user) || String(ticket.createdBy) === user.id;
}

// filter from querystring
function buildFilter(query, user) {
  const filter = {};
  if (!isStaff(user)) filter.createdBy = user.id;

  const status = queryText(query.status);
  const category = queryText(query.category);
  const priority = queryText(query.priority);
  const q = queryText(query.q);

  if (Ticket.STATUSES.includes(status)) filter.status = status;
  if (Ticket.CATEGORIES.includes(category)) filter.category = category;
  if (Ticket.PRIORITIES.includes(priority)) filter.priority = priority;
  if (q) filter.title = { $regex: escapeRegex(q), $options: "i" };

  return { filter, filters: { status, category, priority, q } };
}

// loads the ticket for /tickets/:number
exports.findTicket = async (req, res, next) => {
  const number = Number(req.params.number);
  if (!Number.isInteger(number)) return next("route"); // 404

  const ticket = await Ticket.findOne({ number });
  if (!ticket) return next("route");

  if (!canView(req.session.user, ticket)) {
    return res.status(403).render("403.njk", { title: "Access denied" });
  }
  req.ticket = ticket;
  next();
};

// GET /tickets
exports.index = async (req, res) => {
  const { filter, filters } = buildFilter(req.query, req.session.user);

  const total = await Ticket.countDocuments(filter);
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  const page = Math.min(pages, Math.max(1, parseInt(req.query.page, 10) || 1));

  const tickets = await Ticket.find(filter)
    .sort({ createdAt: -1 })
    .skip((page - 1) * PER_PAGE)
    .limit(PER_PAGE)
    .lean();

  // for pagination links
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => value && params.append(key, value));

  res.render("tickets/index.njk", {
    title: "Tickets",
    tickets,
    total,
    page,
    pages,
    filters,
    baseQuery: params.toString(),
  });
};

// GET /tickets/new
exports.newForm = (req, res) => {
  res.render("tickets/new.njk", { title: "New ticket", values: {}, errors: [] });
};

// POST /tickets
exports.create = async (req, res) => {
  const user = req.session.user;
  const body = req.body || {};

  const ticket = new Ticket({
    title: body.title,
    category: body.category,
    priority: body.priority,
    description: body.description,
    createdBy: user.id,
    createdByName: user.displayName,
  });
  // validate
  const errors = [];
  if (req.uploadError) errors.push(req.uploadError);
  const validationError = ticket.validateSync(["title", "category", "priority", "description"]);
  if (validationError) errors.push(...validationMessages(validationError));

  const showForm = (status, list) =>
    res.status(status).render("tickets/new.njk", { title: "New ticket", values: body, errors: list });

  if (errors.length) return showForm(400, errors);

  // upload file
  if (req.file) {
    try {
      ticket.attachment = await storage.save(req.file);
    } catch (err) {
      console.error("Attachment upload failed:", err);
      return showForm(502, ["Could not upload the attachment, please try again"]);
    }
  }

  ticket.number = await Counter.next("ticket");
  try {
    await ticket.save();
  } catch (err) {
    // remove the file if save failed
    await storage.remove(ticket.attachment);
    throw err;
  }

  // live update
  live.ticketEvent(ticket, {
    type: "ticket:new",
    by: user.id,
    byName: user.displayName,
    ticket: ticket.toSummary(),
  });

  req.session.flash = { type: "success", message: `Ticket #${ticket.number} was created.` };
  res.redirect(`/tickets/${ticket.number}`);
};

// GET /tickets/:number
exports.show = (req, res) => {
  const ticket = req.ticket;
  const user = req.session.user;

  // recently viewed (last 5)
  const recent = (req.session.recentlyViewed || []).filter((t) => t.number !== ticket.number);
  recent.unshift({ number: ticket.number, title: ticket.title, status: ticket.status });
  req.session.recentlyViewed = recent.slice(0, 5);
  req.session.viewCount = (req.session.viewCount || 0) + 1;

  res.render("tickets/show.njk", {
    title: `#${ticket.number} ${ticket.title}`,
    ticket: ticket.toObject(),
    canDelete: isStaff(user) || String(ticket.createdBy) === user.id,
  });
};

// POST comment (form or fetch)
exports.addComment = async (req, res) => {
  const ticket = req.ticket;
  const user = req.session.user;
  const wantsJson = req.accepts(["html", "json"]) === "json";

  ticket.comments.push({
    author: user.id,
    authorName: user.displayName,
    authorRole: user.role,
    text: String((req.body && req.body.text) || ""),
  });

  try {
    await ticket.save();
  } catch (err) {
    if (err.name !== "ValidationError") throw err;
    const message = validationMessages(err)[0];
    if (wantsJson) return res.status(400).json({ error: message });
    req.session.flash = { type: "error", message };
    return res.redirect(`/tickets/${ticket.number}#comments`);
  }

  const c = ticket.comments[ticket.comments.length - 1];
  const comment = {
    id: String(c._id),
    authorName: c.authorName,
    authorRole: c.authorRole,
    text: c.text,
    createdAt: c.createdAt,
  };

  live.ticketEvent(ticket, {
    type: "ticket:comment",
    by: user.id,
    byName: user.displayName,
    number: ticket.number,
    title: ticket.title,
    comment,
  });

  if (wantsJson) return res.status(201).json(comment);
  res.redirect(`/tickets/${ticket.number}#comments`);
};

// used by the form and the dashboard api
async function changeStatus(ticket, status, user) {
  ticket.status = status;
  await ticket.save();
  live.ticketEvent(ticket, {
    type: "ticket:status",
    by: user.id,
    byName: user.displayName,
    number: ticket.number,
    title: ticket.title,
    status: ticket.status,
  });
}
exports.changeStatus = changeStatus;

// POST /tickets/:number/status
exports.updateStatus = async (req, res) => {
  const status = String((req.body && req.body.status) || "");
  if (!Ticket.STATUSES.includes(status)) {
    req.session.flash = { type: "error", message: "Invalid status" };
  } else {
    await changeStatus(req.ticket, status, req.session.user);
    req.session.flash = { type: "success", message: `Status changed to "${status}".` };
  }
  res.redirect(`/tickets/${req.ticket.number}`);
};

// POST /tickets/:number/delete
exports.destroy = async (req, res) => {
  const ticket = req.ticket;
  const user = req.session.user;
  if (!isStaff(user) && String(ticket.createdBy) !== user.id) {
    return res.status(403).render("403.njk", { title: "Access denied" });
  }

  await Ticket.deleteOne({ _id: ticket._id });
  await storage.remove(ticket.attachment);

  req.session.recentlyViewed = (req.session.recentlyViewed || []).filter(
    (t) => t.number !== ticket.number
  );

  live.ticketEvent(ticket, {
    type: "ticket:deleted",
    by: user.id,
    byName: user.displayName,
    number: ticket.number,
    title: ticket.title,
  });

  req.session.flash = { type: "success", message: `Ticket #${ticket.number} was deleted.` };
  res.redirect("/tickets");
};

// download attachment
exports.downloadAttachment = async (req, res, next) => {
  const attachment = req.ticket.attachment;
  if (!attachment || !attachment.key) return next("route");
  try {
    await storage.download(attachment, res);
  } catch (err) {
    if (res.headersSent) return console.error("Download interrupted:", err.message);
    // file missing
    if (err.code === "NOT_FOUND") return next("route");
    next(err);
  }
};

// GET /export.csv
exports.exportCsv = async (req, res) => {
  const { filter } = buildFilter(req.query, req.session.user);
  const tickets = await Ticket.find(filter).sort({ number: 1 }).lean();

  let csv = "number,title,category,priority,status,created_by,created_at,comments\n";
  tickets.forEach((t) => {
    csv +=
      [
        t.number,
        t.title,
        t.category,
        t.priority,
        t.status,
        t.createdByName,
        new Date(t.createdAt).toISOString(),
        t.comments.length,
      ]
        .map(csvCell)
        .join(",") + "\n";
  });

  res.attachment("tickets.csv");
  res.type("text/csv").send(csv);
};

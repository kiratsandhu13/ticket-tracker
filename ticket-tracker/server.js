// main server file
require("dotenv").config();

const fs = require("fs");
const http = require("http");
const https = require("https");
const path = require("path");
const express = require("express");
const expressWs = require("express-ws");
const mongoose = require("mongoose");
const session = require("express-session");
const MongoStore = require("connect-mongo");
const nunjucks = require("nunjucks");

const Ticket = require("./models/Ticket");
const live = require("./live");
const setLocals = require("./middleware/locals");

const PORT = process.env.PORT || 3000;
const MONGODB_URI = process.env.MONGODB_URI;

if (!MONGODB_URI) {
  console.error("MONGODB_URI is missing. Copy .env.example to .env and add your Atlas connection string.");
  process.exit(1);
}

const app = express();

// https if HTTPS=true in .env (week 12)
const useHttps = process.env.HTTPS === "true";
const server = useHttps
  ? https.createServer(
      {
        key: fs.readFileSync(path.join(__dirname, "certs", "privateKey.key")),
        cert: fs.readFileSync(path.join(__dirname, "certs", "certificate.crt")),
      },
      app
    )
  : http.createServer(app);

// websockets
expressWs(app, server);

// nunjucks
const env = nunjucks.configure(path.join(__dirname, "views"), {
  autoescape: true,
  express: app,
});
app.set("view engine", "njk");

// globals for templates
env.addGlobal("STATUSES", Ticket.STATUSES);
env.addGlobal("CATEGORIES", Ticket.CATEGORIES);
env.addGlobal("PRIORITIES", Ticket.PRIORITIES);
env.addGlobal("isOverdue", Ticket.isOverdue);

// filters
env.addFilter("date", (value) =>
  value ? new Date(value).toLocaleString("en-CA", { dateStyle: "medium", timeStyle: "short" }) : ""
);
env.addFilter("ago", (value) => {
  if (!value) return "";
  const seconds = Math.round((Date.now() - new Date(value)) / 1000);
  if (seconds < 60) return "just now";
  const units = [["day", 86400], ["hour", 3600], ["minute", 60]];
  for (const [name, size] of units) {
    const n = Math.floor(seconds / size);
    if (n >= 1) return `${n} ${name}${n > 1 ? "s" : ""} ago`;
  }
  return "";
});
env.addFilter("filesize", (bytes) =>
  bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.ceil((bytes || 0) / 1024)} KB`
);

// middleware
// needed for render
if (process.env.NODE_ENV === "production") app.set("trust proxy", 1);

app.use(express.static(path.join(__dirname, "public")));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// sessions (saved in mongo)
app.use(
  session({
    name: "tracker.sid",
    secret: process.env.SESSION_SECRET || "dev-only-secret-change-me",
    resave: false,
    saveUninitialized: false,
    store: MongoStore.create({ mongoUrl: MONGODB_URI, collectionName: "sessions" }),
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: useHttps || process.env.NODE_ENV === "production",
      maxAge: 1000 * 60 * 60 * 24, // 1 day
    },
  })
);

app.use(setLocals);

// websocket for live updates
app.ws("/live", (ws, req) => {
  if (!req.session || !req.session.user) return ws.close(1008, "Please log in");
  live.register(ws, req.session.user);
  ws.on("message", (msg) => {
    if (String(msg) === "ping") ws.send("pong"); // keep alive
  });
});

// routes
app.use("/", require("./routes/pages"));
app.use("/", require("./routes/auth"));
app.use("/tickets", require("./routes/tickets"));
app.use("/", require("./routes/dashboard"));

// 404
app.use((req, res) => {
  if (req.originalUrl.startsWith("/api/")) return res.status(404).json({ error: "Not found" });
  res.status(404).render("404.njk", { title: "Page not found" });
});

// 500
app.use((err, req, res, next) => {
  console.error(err);
  if (res.headersSent) return next(err);
  if (req.originalUrl.startsWith("/api/")) return res.status(500).json({ error: "Server error" });
  res.status(500).render("500.njk", { title: "Something went wrong" });
});

// connect to db then start
mongoose
  .connect(MONGODB_URI)
  .then(() => {
    console.log("Connected to MongoDB");
    console.log(`Attachments are stored in ${require("./utils/storage").useB2 ? "Backblaze B2" : "the local uploads/ folder"}`);
    server.listen(PORT, "0.0.0.0", () => {
      console.log(`Listening on ${useHttps ? "https" : "http"}://localhost:${PORT}`);
    });
    // overdue check every minute
    require("./utils/overdue").start();
  })
  .catch((err) => {
    console.error("Could not connect to MongoDB:", err.message);
    process.exit(1);
  });

// runs on every page

// dark mode
const themeToggle = document.getElementById("theme-toggle");
if (themeToggle) {
  themeToggle.addEventListener("click", () => {
    const html = document.documentElement;
    const next = html.dataset.theme === "dark" ? "light" : "dark";
    html.dataset.theme = next;
    // save in session
    fetch("/api/preferences/theme", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ theme: next }),
    }).catch(() => {});
  });
}

// confirm before delete
document.querySelectorAll("form[data-confirm]").forEach((form) => {
  form.addEventListener("submit", (event) => {
    if (!confirm(form.dataset.confirm)) event.preventDefault();
  });
});

// toasts
function showToast(message, link) {
  const box = document.getElementById("toasts");
  if (!box) return;
  const toast = document.createElement(link ? "a" : "div");
  toast.className = "toast";
  toast.textContent = message;
  if (link) toast.href = link;
  box.appendChild(toast);
  setTimeout(() => toast.classList.add("hide"), 5000);
  setTimeout(() => toast.remove(), 5600);
}

// websocket
const myId = document.body.dataset.userId; // empty if not logged in

function setLiveStatus(online) {
  document.querySelectorAll("[data-live-status]").forEach((el) => {
    el.textContent = online ? "live" : "offline";
    el.classList.toggle("online", online);
  });
}

// toast text
function describe(data) {
  const who = data.byName;
  switch (data.type) {
    case "ticket:new":
      return `${who} opened ticket #${data.ticket.number}: ${data.ticket.title}`;
    case "ticket:status":
      return `#${data.number} ${data.title} is now "${data.status}"`;
    case "ticket:comment":
      return `${who} commented on #${data.number} ${data.title}`;
    case "ticket:deleted":
      return `${who} deleted ticket #${data.number}`;
    case "ticket:overdue":
      return `Overdue: #${data.number} ${data.title} (${data.priority}) has no staff reply yet`;
    default:
      return null;
  }
}

function connectLive() {
  const protocol = location.protocol === "https:" ? "wss" : "ws";
  const ws = new WebSocket(`${protocol}://${location.host}/live`);
  let pingTimer;

  ws.onopen = () => {
    setLiveStatus(true);
    // ping every 30s so it doesnt disconnect
    pingTimer = setInterval(() => ws.send("ping"), 30000);
  };

  ws.onmessage = (event) => {
    if (event.data === "pong") return;
    const data = JSON.parse(event.data);

    // for dashboard.js / ticket.js
    window.dispatchEvent(new CustomEvent("live", { detail: data }));

    // no toast for my own stuff
    if (data.by === myId) return;
    const message = describe(data);
    const number = data.number || (data.ticket && data.ticket.number);
    const link = data.type === "ticket:deleted" ? null : `/tickets/${number}`;
    if (message) showToast(message, link);
  };

  ws.onclose = () => {
    setLiveStatus(false);
    clearInterval(pingTimer);
    setTimeout(connectLive, 3000); // reconnect
  };
}

if (myId) connectLive();

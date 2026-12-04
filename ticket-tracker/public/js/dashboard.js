// dashboard page

const rows = document.getElementById("rows");
const statusFilter = document.querySelector(".filters-inline select[name=status]");
const categoryFilter = document.querySelector(".filters-inline select[name=category]");
const STATUSES = ["open", "in progress", "closed"];

// make an element (textContent so no xss)
function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function updateCounts(counts) {
  document.querySelectorAll("[data-count]").forEach((span) => {
    span.textContent = counts[span.dataset.count] ?? 0;
  });
}

function renderRows(tickets) {
  rows.textContent = "";
  if (tickets.length === 0) {
    const tr = el("tr");
    const td = el("td", "No tickets match these filters.", "muted");
    td.colSpan = 7;
    tr.appendChild(td);
    rows.appendChild(tr);
    return;
  }

  tickets.forEach((t) => {
    const tr = el("tr");
    tr.id = `row-${t.number}`;

    const link = el("a", t.title);
    link.href = `/tickets/${t.number}`;
    const titleCell = el("td");
    titleCell.appendChild(link);
    if (t.overdue) titleCell.append(" ", el("span", "overdue", "badge badge-overdue"));

    const priority = el("td");
    priority.appendChild(el("span", t.priority, `badge priority-${t.priority}`));

    // status dropdown
    const select = el("select");
    select.className = `status-select status-${t.status.replace(" ", "-")}`;
    STATUSES.forEach((s) => {
      const option = el("option", s);
      option.value = s;
      if (s === t.status) option.selected = true;
      select.appendChild(option);
    });
    select.addEventListener("change", () => changeStatus(t.number, select.value));
    const statusCell = el("td");
    statusCell.appendChild(select);

    tr.append(
      el("td", t.number, "num"),
      titleCell,
      el("td", t.category),
      priority,
      el("td", t.createdByName),
      el("td", new Date(t.updatedAt).toLocaleString("en-CA", { dateStyle: "medium", timeStyle: "short" }), "muted small"),
      statusCell
    );
    rows.appendChild(tr);
  });
}

// load tickets
async function loadTickets() {
  const params = new URLSearchParams();
  if (statusFilter.value) params.set("status", statusFilter.value);
  if (categoryFilter.value) params.set("category", categoryFilter.value);

  const res = await fetch(`/api/tickets?${params}`);
  if (!res.ok) {
    rows.innerHTML = '<tr><td colspan="7">Could not load tickets.</td></tr>';
    return;
  }
  const data = await res.json();
  updateCounts(data.counts);
  renderRows(data.tickets);
}

// PATCH /api/tickets/:number/status
async function changeStatus(number, status) {
  const res = await fetch(`/api/tickets/${number}/status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status }),
  });
  if (!res.ok) showToast("Update failed, please try again");
  await loadTickets();
  highlight(number);
}

// highlight the row
function highlight(number) {
  const row = document.getElementById(`row-${number}`);
  if (!row) return;
  row.classList.remove("flash-row");
  void row.offsetWidth; // restart animation
  row.classList.add("flash-row");
}

// reload when something changes
let reloadTimer;
window.addEventListener("live", (event) => {
  const data = event.detail;
  clearTimeout(reloadTimer);
  reloadTimer = setTimeout(async () => {
    await loadTickets();
    highlight(data.number || (data.ticket && data.ticket.number));
  }, 200);
});

statusFilter.addEventListener("change", loadTickets);
categoryFilter.addEventListener("change", loadTickets);

loadTickets();

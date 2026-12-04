// ticket page

const page = document.querySelector("[data-ticket-number]");
const ticketNumber = Number(page.dataset.ticketNumber);
const list = document.getElementById("comment-list");
const form = document.getElementById("comment-form");
const errorBox = document.getElementById("comment-error");
const countLabel = document.getElementById("comment-count");

// add a comment to the list
function addComment(c) {
  if (document.getElementById(`comment-${c.id}`)) return;
  const empty = document.getElementById("no-comments");
  if (empty) empty.remove();

  const li = document.createElement("li");
  li.id = `comment-${c.id}`;
  li.className = "comment new" + (c.authorRole === "staff" ? " from-staff" : "");

  const head = document.createElement("div");
  head.className = "comment-head";
  const name = document.createElement("strong");
  name.textContent = c.authorName;
  head.appendChild(name);
  if (c.authorRole === "staff") {
    const tag = document.createElement("span");
    tag.className = "tag";
    tag.textContent = "staff";
    head.appendChild(tag);
  }
  const time = document.createElement("span");
  time.className = "muted small";
  time.textContent = new Date(c.createdAt).toLocaleString("en-CA", { dateStyle: "medium", timeStyle: "short" });
  head.appendChild(time);

  const text = document.createElement("p");
  text.className = "pre";
  text.textContent = c.text;

  li.append(head, text);
  list.appendChild(li);
  countLabel.textContent = `(${list.querySelectorAll(".comment").length})`;
}

// post comment with fetch
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  errorBox.hidden = true;
  const button = form.querySelector("button");
  button.disabled = true;

  try {
    const res = await fetch(form.action, {
      method: "POST",
      headers: { Accept: "application/json" },
      body: new URLSearchParams(new FormData(form)),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Could not post comment");
    addComment(data);
    form.reset();
  } catch (err) {
    errorBox.textContent = err.message;
    errorBox.hidden = false;
  } finally {
    button.disabled = false;
  }
});

// live updates
window.addEventListener("live", (event) => {
  const data = event.detail;
  if (data.number !== ticketNumber) return;

  if (data.type === "ticket:comment") {
    addComment(data.comment);
    const notice = document.getElementById("overdue-notice");
    if (notice && data.comment.authorRole === "staff") notice.remove();
  }

  if (data.type === "ticket:status") {
    document.querySelectorAll("[data-status-badge]").forEach((badge) => {
      badge.textContent = data.status;
      badge.className = `badge status-${data.status.replace(" ", "-")}`;
    });
    const select = document.querySelector("select[name=status]");
    if (select) select.value = data.status;
  }

  if (data.type === "ticket:deleted") {
    document.getElementById("deleted-notice").hidden = false;
    form.querySelector("button").disabled = true;
  }
});

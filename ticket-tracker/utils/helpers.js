// helpers

// mongoose errors -> list of messages
function validationMessages(err) {
  return Object.values(err.errors).map((e) => e.message);
}

// only strings from the query
function queryText(value) {
  return typeof value === "string" ? value.trim() : "";
}

// escape for $regex
function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// csv cell (escape quotes, stop excel formulas)
function csvCell(value) {
  let s = String(value ?? "");
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
}

// only redirect inside our site
function safeRedirect(target) {
  return typeof target === "string" && target.startsWith("/") && !target.startsWith("//")
    ? target
    : "/";
}

module.exports = { validationMessages, queryText, escapeRegex, csvCell, safeRedirect };

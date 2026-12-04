// connected websockets
const clients = new Set();

function register(ws, user) {
  const client = { ws, user };
  clients.add(client);
  ws.on("close", () => clients.delete(client));
}

function send(client, data) {
  // 1 = open
  if (client.ws.readyState === 1) client.ws.send(JSON.stringify(data));
}

// send to staff + the ticket owner
function ticketEvent(ticket, data) {
  const ownerId = String(ticket.createdBy);
  clients.forEach((client) => {
    if (client.user.role === "staff" || client.user.id === ownerId) send(client, data);
  });
}

// staff only
function staffEvent(data) {
  clients.forEach((client) => {
    if (client.user.role === "staff") send(client, data);
  });
}

module.exports = { register, ticketEvent, staffEvent };

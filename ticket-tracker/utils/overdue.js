// checks for overdue tickets every minute
const Ticket = require("../models/Ticket");
const live = require("../live");

const CHECK_EVERY = 60 * 1000; // 1 minute

async function check() {
  const tickets = await Ticket.find({ ...Ticket.overdueFilter(), overdueAlerted: { $ne: true } });

  for (const ticket of tickets) {
    // timestamps false so updatedAt doesnt change
    await Ticket.updateOne({ _id: ticket._id }, { overdueAlerted: true }, { timestamps: false });
    live.staffEvent({
      type: "ticket:overdue",
      number: ticket.number,
      title: ticket.title,
      priority: ticket.priority,
    });
  }
}

function start() {
  setInterval(() => {
    check().catch((err) => console.error("Overdue check failed:", err.message));
  }, CHECK_EVERY);
}

module.exports = { start, check };

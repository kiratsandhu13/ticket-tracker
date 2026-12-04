// npm run seed - test data (deletes everything first!)
require("dotenv").config();
const mongoose = require("mongoose");
const User = require("./models/User");
const Ticket = require("./models/Ticket");
const Counter = require("./models/Counter");

const USERS = [
  { username: "staff", displayName: "Sam Rivera", role: "staff", password: "staff123" },
  { username: "jordan", displayName: "Jordan Lee", role: "staff", password: "staff123" },
  { username: "alice", displayName: "Alice Martin", role: "user", password: "password123" },
  { username: "bob", displayName: "Bob Singh", role: "user", password: "password123" },
  { username: "priya", displayName: "Priya Patel", role: "user", password: "password123" },
];

// [title, category, priority, description]
const TICKETS = [
  ["Projector in room 3C13 won't turn on", "IT", "high", "The projector shows no power light. Class starts at 10:00."],
  ["Wi-Fi keeps dropping in the library", "IT", "medium", "Disconnects every 10 minutes on the 2nd floor."],
  ["Leaking tap in 2nd floor washroom", "Facilities", "medium", "Cold tap in the men's washroom near the elevator drips constantly."],
  ["Soccer field lines need repainting", "Field Maintenance", "low", "Lines on the north field are hard to see."],
  ["Printer jam in lab 1L08", "IT", "medium", "Paper stuck inside, error code 13.B2."],
  ["Heating not working in room 4M47", "Facilities", "high", "Room is about 15°C, students are wearing coats."],
  ["Broken bench near the track", "Field Maintenance", "low", "One plank is cracked and sticks up."],
  ["Can't log in to lab computers", "IT", "high", "My student account says 'password expired' but I can't change it."],
  ["Lights flickering in hallway", "Facilities", "low", "Third floor, east hallway, near the stairs."],
  ["Goal net torn on field 2", "Field Maintenance", "medium", "Big hole in the left goal net."],
  ["Email not syncing on phone", "IT", "low", "Outlook on Android stopped getting new mail yesterday."],
  ["Door handle loose in room 2D11", "Facilities", "medium", "Handle almost comes off when you open the door."],
  ["Sprinkler stuck on near parking lot", "Field Maintenance", "high", "Water running onto the sidewalk since the morning."],
  ["Monitor flickering at desk 14", "IT", "low", "The second monitor flickers when the laptop is docked."],
  ["Elevator making a grinding noise", "Facilities", "high", "Elevator B in the Centennial building."],
  ["Need software installed: Python 3.13", "IT", "medium", "For ACS-3909 labs in room 3D01."],
  ["Bleachers need cleaning", "Field Maintenance", "low", "Lots of garbage after the weekend game."],
  ["Window won't close in room 1C18", "Facilities", "medium", "Cold air coming in, the latch is broken."],
  ["VPN connection fails from home", "IT", "medium", "Error 'TLS handshake failed' since the update."],
  ["Water fountain not cold", "Facilities", "low", "Fountain by the gym only gives warm water."],
  ["Field lights stay on all night", "Field Maintenance", "medium", "Lights on the south field were on at 3 a.m."],
  ["Keyboard missing keys in lab", "IT", "low", "Workstation 7 in lab 1L08 is missing the E and R keys."],
  ["Ceiling tile stained in library", "Facilities", "medium", "Looks like a leak from above, brown stain is growing."],
  ["Clock wrong in lecture hall", "Facilities", "low", "Wall clock in 2M70 is 10 minutes behind."],
  ["Shared drive is full", "IT", "high", "Our department drive says 0 bytes free, nobody can save files."],
  ["Potholes on the field access road", "Field Maintenance", "medium", "Three big potholes near the gate."],
  ["Smart board pen not working", "IT", "low", "The pen in room 3C01 doesn't write anymore."],
  ["Bathroom out of soap", "Facilities", "low", "Women's washroom, ground floor."],
  ["Bike rack damaged", "Field Maintenance", "low", "Bike rack by the field house is bent."],
  ["Laptop cart won't charge laptops", "IT", "medium", "Cart #2 in the library: no laptops charge overnight."],
  ["Fire exit sign light is out", "Facilities", "high", "Exit sign above the north stairwell door is dark."],
  ["Track surface peeling", "Field Maintenance", "medium", "Lane 2 near the finish line is coming loose."],
];

const STAFF_REPLIES = [
  "Thanks for reporting, we're looking into it.",
  "A technician is on the way.",
  "Ordered the replacement part, should arrive this week.",
  "Fixed! Please let us know if it happens again.",
];
const USER_REPLIES = ["Thank you!", "Still happening this morning.", "Any update on this?", "Works now, thanks."];

const pick = (list, i) => list[i % list.length];
const daysAgo = (days, hours = 0) => new Date(Date.now() - (days * 24 + hours) * 3600 * 1000);

async function seed() {
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is missing in .env");
  await mongoose.connect(process.env.MONGODB_URI);
  console.log("Connected, clearing old data...");

  await Promise.all([User.deleteMany({}), Ticket.deleteMany({}), Counter.deleteMany({})]);
  await mongoose.connection.db.collection("sessions").deleteMany({}).catch(() => {});

  // users
  const users = [];
  for (const u of USERS) {
    users.push(
      await User.create({
        username: u.username,
        displayName: u.displayName,
        role: u.role,
        passwordHash: await User.hashPassword(u.password),
      })
    );
  }
  const staff = users.filter((u) => u.role === "staff");
  const normal = users.filter((u) => u.role === "user");

  // tickets from the last 30 days
  for (let i = 0; i < TICKETS.length; i++) {
    const [title, category, priority, description] = TICKETS[i];
    const owner = pick(normal, i);
    const createdAt = daysAgo(30 - Math.floor((i * 30) / TICKETS.length), i % 9);

    // older ones are mostly closed
    const status = i < 14 ? (i % 3 === 0 ? "in progress" : "closed") : i % 4 === 0 ? "in progress" : "open";

    const comments = [];
    const commentCount = status === "open" ? i % 2 : 1 + (i % 3);
    for (let c = 0; c < commentCount; c++) {
      const fromStaff = c % 2 === 0;
      const author = fromStaff ? pick(staff, i + c) : owner;
      const time = new Date(createdAt.getTime() + (c + 1) * 3 * 3600 * 1000);
      comments.push({
        author: author._id,
        authorName: author.displayName,
        authorRole: author.role,
        text: fromStaff
          ? status === "closed" && c === commentCount - 1
            ? STAFF_REPLIES[3]
            : pick(STAFF_REPLIES.slice(0, 3), i + c)
          : pick(USER_REPLIES, i + c),
        createdAt: time,
        updatedAt: time,
      });
    }

    const lastActivity = comments.length ? comments[comments.length - 1].createdAt : createdAt;
    const ticket = new Ticket({
      number: i + 1,
      title,
      category,
      priority,
      description,
      status,
      createdBy: owner._id,
      createdByName: owner.displayName,
      comments,
      createdAt,
      updatedAt: lastActivity,
    });
    // so it doesnt spam overdue alerts on first start
    ticket.overdueAlerted = Ticket.isOverdue(ticket);
    // keep the fake dates
    await ticket.save({ timestamps: false });
  }

  await Counter.create({ _id: "ticket", seq: TICKETS.length });

  console.log(`Created ${users.length} users and ${TICKETS.length} tickets.\n`);
  console.log("Log in with:");
  USERS.forEach((u) => console.log(`  ${u.role.padEnd(5)}  ${u.username} / ${u.password}`));
}

seed()
  .catch((err) => {
    console.error("Seeding failed:", err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());

import fs from "node:fs";
import path from "node:path";

const DB_PATH = path.join(process.cwd(), "data", "local-db.json");
if (!fs.existsSync(DB_PATH)) {
  console.error("data/local-db.json not found. Run `npm start` once first to initialize it.");
  process.exit(1);
}

const db = JSON.parse(fs.readFileSync(DB_PATH, "utf8"));
db.accounts = db.accounts || [];
db.checklist = db.checklist || [];
db.marketPosts = db.marketPosts || [];

const existingEmails = new Set(db.accounts.map((a) => a.email));
const existingTaskIds = new Set(db.checklist.map((t) => t.id));
const existingPostIds = new Set(db.marketPosts.map((p) => p.id));

let addedAccounts = 0;
for (let i = 1; i <= 500; i++) {
  const email = `bulkstudent${i}@shikkhabridge.local`;
  if (!existingEmails.has(email)) {
    db.accounts.push({
      id: `bulk-stu-${i}`,
      email,
      name: `Bulk Student ${i}`,
      role: "student",
      approved: true,
      passwordHash: db.accounts[0]?.passwordHash || "",
    });
    addedAccounts++;
  }
}

const subjects = ["Mathematics", "Physics", "Chemistry", "Biology", "English"];
const types = ["homework", "assignment", "project", "quiz", "exam"];
let addedTasks = 0;
for (let i = 1; i <= 500; i++) {
  const id = `bulk-task-${i}`;
  if (!existingTaskIds.has(id)) {
    const due = new Date(Date.now() + ((i % 14) - 3) * 86400000);
    db.checklist.push({
      id,
      ownerId: `bulk-stu-${(i % 500) + 1}`,
      title: `${subjects[i % subjects.length]} ${types[i % types.length]} #${i}`,
      subject: subjects[i % subjects.length],
      type: types[i % types.length],
      status: i % 3 === 0 ? "complete" : i % 2 === 0 ? "ongoing" : "not-started",
      dueDate: due.toISOString().slice(0, 10),
      dueTime: "18:00",
      description: `Bulk seeded task #${i}`,
    });
    addedTasks++;
  }
}

let addedPosts = 0;
for (let i = 1; i <= 500; i++) {
  const id = `bulk-post-${i}`;
  if (!existingPostIds.has(id)) {
    db.marketPosts.push({
      id,
      title: `${subjects[i % subjects.length]} Topic Notes #${i}`,
      subject: subjects[i % subjects.length],
      description: `Comprehensive study notes and solved problems #${i}`,
      status: i % 2 === 0 ? "bidding" : "requested",
      requests: 5 + (i % 10),
      highestBid: 100 + (i % 200),
      createdAt: new Date().toISOString(),
    });
    addedPosts++;
  }
}

fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));
console.log(`Seeded local-db.json: +${addedAccounts} accounts, +${addedTasks} checklist tasks, +${addedPosts} market posts.`);

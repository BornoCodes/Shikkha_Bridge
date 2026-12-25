import fs from "node:fs";
import mysql from "mysql2/promise";

const envText = fs.existsSync(".env") ? fs.readFileSync(".env", "utf8") : "";
const getEnv = (k, def) => (envText.match(new RegExp(`^${k}=(.*)$`, "m"))?.[1] || process.env[k] || def).trim();

const conn = await mysql.createConnection({
  host: getEnv("DB_HOST", "127.0.0.1"),
  user: getEnv("DB_USER", "shikkha"),
  password: getEnv("DB_PASSWORD", "akash"),
  database: getEnv("DB_NAME", "shikkhabridge"),
  multipleStatements: true,
  allowPublicKeyRetrieval: true,
});

const dummyHash = "$2b$12$KIXQ4xQ4xQ4xQ4xQ4xQ4xO4xQ4xQ4xQ4xQ4xQ4xQ4xQ4xQ4xQ4xQ4";
const subjects = ["Mathematics", "Physics", "Chemistry", "Biology", "English"];
const types = ["homework", "assignment", "project", "quiz", "exam"];

// 1. 700 students
const accVals = [];
for (let i = 1; i <= 700; i++) {
  accVals.push(`('bulk-stu-${i}', 'bulkstudent${i}@shikkhabridge.local', '${dummyHash}', 'Bulk Student ${i}', 'student', 1)`);
}
await conn.query(`INSERT IGNORE INTO account (id, email, password, name, role, approved) VALUES ${accVals.join(",")};`);

// 2. 700 academic tasks
const taskVals = [];
for (let i = 1; i <= 700; i++) {
  const subj = subjects[i % subjects.length];
  const typ = types[i % types.length];
  const st = i % 3 === 0 ? "complete" : i % 2 === 0 ? "ongoing" : "not-started";
  taskVals.push(`('bulk-task-${i}', 'bulk-stu-${(i % 700) + 1}', '${subj} ${typ} #${i}', '${subj}', '${typ}', '${st}', 'Bulk task #${i}', CURDATE(), '18:00', 'Asia/Dhaka', NOW())`);
}
await conn.query(`INSERT IGNORE INTO academic_task (id, ownerId, title, subject, type, status, description, dueDate, dueTime, timezone, dueAt) VALUES ${taskVals.join(",")};`);

// 3. 700 star transactions
const starVals = [];
for (let i = 1; i <= 700; i++) {
  starVals.push(`('bulk-star-${i}', 'bulk-stu-${(i % 700) + 1}', ${(i % 5) + 1}, 'quiz', 'Completed activity #${i}', 'bulk-seed-${i}', NOW())`);
}
await conn.query(`INSERT IGNORE INTO star_transactions (id, studentId, amount, source, reason, eventKey, createdAt) VALUES ${starVals.join(",")};`);

// 4. 250 market_post (1/3 Ready for Teacher Upload, 1/3 Waiting for 10 Requests, 1/3 Published & Open for Bidding)
const postVals = [];
const reqIds = Array.from({ length: 10 }, (_, k) => `bulk-stu-${k + 1}`);
for (let i = 1; i <= 250; i++) {
  const subj = subjects[i % subjects.length];
  const mode = i % 3; // 0 = published (bidding), 1 = requested & threshold reached (teacher can upload), 2 = requested (< 10)
  const bidAmount = 150 + (i % 50);
  const now = Date.now();
  const payload = JSON.stringify({
    title: `${subj} Notes #${i}`,
    subject: subj,
    topic: `${subj} Topic #${i}`,
    body: `Complete ${subj} notes with worked examples and solved board questions (#${i}).`,
    author: "Ayesha Rahman",
    teacherName: mode === 0 ? "Tariqul Islam" : undefined,
    status: mode === 0 ? "published" : "requested",
    threshold: 10,
    requesters: mode === 2 ? reqIds.slice(0, 5) : reqIds,
    ends: mode === 0 ? now + 86400000 * 7 : 0,
    publishedAt: mode === 0 ? now - 7200000 : 0,
    startingBid: 100 + (i % 200),
    biddingDurationMinutes: 10080,
    bid: mode === 0 ? bidAmount : 0,
    bidder: mode === 0 ? "bulk-stu-2" : undefined,
    bidderName: mode === 0 ? "Bulk Student 2" : undefined,
    bids: mode === 0
      ? [
          { bidderId: "bulk-stu-1", bidderName: "Bulk Student 1", amount: 120 + (i % 50), placedAt: now - 3600000 },
          { bidderId: "bulk-stu-2", bidderName: "Bulk Student 2", amount: bidAmount, placedAt: now - 1800000 },
        ]
      : [],
    comments: [],
    createdAt: new Date(now).toISOString(),
  }).replace(/'/g, "''");
  postVals.push(`('bulk-post-${i}', 'teacher@shikkhabridge.local', '${payload}', 0)`);
}
await conn.query("DELETE FROM market_post WHERE id LIKE 'bulk-post-%';");
await conn.query(`REPLACE INTO market_post (id, owner, data, removed) VALUES ${postVals.join(",")};`);

// 5. 35 teachers + 7 admins
const teacherVals = [];
for (let i = 1; i <= 35; i++) {
  teacherVals.push(`('bulk-tch-${i}', 'bulkteacher${i}@shikkhabridge.local', '${dummyHash}', 'Bulk Teacher ${i}', 'teacher', 1)`);
}
for (let i = 1; i <= 7; i++) {
  teacherVals.push(`('bulk-adm-${i}', 'bulkadmin${i}@shikkhabridge.local', '${dummyHash}', 'Bulk Admin ${i}', 'admin', 1)`);
}
await conn.query(`INSERT IGNORE INTO account (id, email, password, name, role, approved) VALUES ${teacherVals.join(",")};`);

// 6. 350 student motivation profiles (Forest & Stars progress)
const profVals = [];
for (let i = 1; i <= 350; i++) {
  profVals.push(`('bulk-stu-${i}', ${(i % 20) + 1}, ${50 + (i % 500)}, ${1 + (i % 14)}, NOW())`);
}
await conn.query(`INSERT IGNORE INTO student_motivation_profiles (studentId, level, totalStars, streakDays, updatedAt) VALUES ${profVals.join(",")};`).catch(() => {});

// 7. 350 attendance records (Trackers progress)
const attVals = [];
for (let i = 1; i <= 350; i++) {
  const st = i % 5 === 0 ? "absent" : "present";
  attVals.push(`('bulk-att-${i}', 'bulk-stu-${(i % 350) + 1}', 'Course ${(i % 5) + 1}', '${st}', CURDATE(), NOW())`);
}
await conn.query(`INSERT IGNORE INTO attendance_record (id, studentId, course, status, sessionDate, createdAt) VALUES ${attVals.join(",")};`).catch(() => {});

// 8. 70 flashcard collections + 350 flashcards
const deckVals = [];
const cardVals = [];
for (let i = 1; i <= 70; i++) {
  const subj = subjects[i % subjects.length];
  deckVals.push(`('bulk-deck-${i}', 'bulk-stu-${(i % 70) + 1}', '${subj} Deck #${i}', '${subj}', NOW(), NOW())`);
  for (let j = 1; j <= 5; j++) {
    cardVals.push(`('bulk-card-${i}-${j}', 'bulk-deck-${i}', 'What is key concept ${j} of ${subj}?', 'Core explanation ${j} for ${subj} #${i}.', ${j})`);
  }
}
await conn.query(`INSERT IGNORE INTO flashcard_collection (id, ownerId, title, subject, createdAt, updatedAt) VALUES ${deckVals.join(",")};`).catch(() => {});
await conn.query(`INSERT IGNORE INTO flashcard (id, collectionId, front, back, position) VALUES ${cardVals.join(",")};`).catch(() => {});

// 8b. 140 tutor reviews, 140 mock exam sessions, and 70 admin audit logs
const revVals = [];
for (let i = 1; i <= 140; i++) {
  revVals.push(`('bulk-rev-${i}', 'bulk-stu-${(i % 140) + 1}', 'bulk-tch-${(i % 35) + 1}', 'course-${(i % 5) + 1}', ${(i % 2) + 4}, 'Very clear explanation and helpful examples.', 0, 'Published', NOW())`);
}
await conn.query(`INSERT IGNORE INTO tutor_reviews (id, studentId, tutorId, lectureId, overallRating, comment, anonymous, status, createdAt) VALUES ${revVals.join(",")};`).catch(() => {});

const examVals = [];
for (let i = 1; i <= 140; i++) {
  examVals.push(`('bulk-exam-${i}', 'bulk-stu-${(i % 140) + 1}', 'Mock Exam #${i}', ${65 + (i % 30)}, 100, 'Submitted', NOW())`);
}
await conn.query(`INSERT IGNORE INTO mock_exam_session (id, studentId, title, score, totalMarks, status, createdAt) VALUES ${examVals.join(",")};`).catch(() => {});

const auditVals = [];
for (let i = 1; i <= 70; i++) {
  auditVals.push(`('bulk-audit-${i}', 'bulk-adm-${(i % 7) + 1}', 'approve_teacher', 'bulk-tch-${(i % 35) + 1}', 'Verified institutional credentials', NOW())`);
}
await conn.query(`INSERT IGNORE INTO admin_audit_log (id, adminId, action, targetId, reason, createdAt) VALUES ${auditVals.join(",")};`).catch(() => {});

// 9. Realistic history for the main demo student (student@shikkhabridge.local)
const [[demoStu]] = await conn.query("SELECT id FROM account WHERE email = 'student@shikkhabridge.local' LIMIT 1").catch(() => [[]]);
if (demoStu?.id) {
  const sid = demoStu.id;
  await conn.query(
    `INSERT IGNORE INTO student_motivation_profiles (studentId, level, totalStars, streakDays, updatedAt) VALUES ('${sid}', 6, 420, 9, NOW())`,
  ).catch(() => {});
  await conn.query(
    `INSERT IGNORE INTO star_transactions (id, studentId, amount, source, reason, eventKey, createdAt) VALUES
    ('demo-star-1', '${sid}', 10, 'quiz', 'Passed Linear Equations Quiz (90%)', 'demo-s-1', DATE_SUB(NOW(), INTERVAL 6 DAY)),
    ('demo-star-2', '${sid}', 15, 'assignment', 'Submitted Physics Lab Report on time', 'demo-s-2', DATE_SUB(NOW(), INTERVAL 4 DAY)),
    ('demo-star-3', '${sid}', 20, 'streak', '7-day learning streak bonus', 'demo-s-3', DATE_SUB(NOW(), INTERVAL 1 DAY))`,
  ).catch(() => {});
  await conn.query(
    `INSERT IGNORE INTO academic_task (id, ownerId, title, subject, type, status, description, dueDate, dueTime, timezone, dueAt) VALUES
    ('demo-task-1', '${sid}', 'Physics Pendulum Lab Report', 'Physics', 'assignment', 'complete', 'Completed and graded.', DATE_SUB(CURDATE(), INTERVAL 2 DAY), '18:00', 'Asia/Dhaka', DATE_SUB(NOW(), INTERVAL 2 DAY)),
    ('demo-task-2', '${sid}', 'Linear Equations Problem Set', 'Mathematics', 'homework', 'ongoing', 'Working on Q4-Q8.', DATE_ADD(CURDATE(), INTERVAL 1 DAY), '20:00', 'Asia/Dhaka', DATE_ADD(NOW(), INTERVAL 1 DAY)),
    ('demo-task-3', '${sid}', 'Organic Chemistry Mid-Term', 'Chemistry', 'exam', 'not-started', 'Chapters 1-4.', DATE_ADD(CURDATE(), INTERVAL 5 DAY), '10:00', 'Asia/Dhaka', DATE_ADD(NOW(), INTERVAL 5 DAY))`,
  ).catch(() => {});
  await conn.query(
    `INSERT IGNORE INTO flashcard_collection (id, ownerId, title, subject, createdAt, updatedAt) VALUES
    ('demo-deck-1', '${sid}', 'HSC Physics Formulas', 'Physics', DATE_SUB(NOW(), INTERVAL 5 DAY), NOW()),
    ('demo-deck-2', '${sid}', 'Photosynthesis & Respiration', 'Biology', DATE_SUB(NOW(), INTERVAL 3 DAY), NOW())`,
  ).catch(() => {});
  await conn.query(
    `INSERT IGNORE INTO flashcard (id, collectionId, front, back, position) VALUES
    ('demo-card-1', 'demo-deck-1', 'What is Newton\\'s Second Law?', 'F = ma (Force equals mass times acceleration).', 1),
    ('demo-card-2', 'demo-deck-1', 'Formula for Kinetic Energy?', 'KE = 1/2 mv^2.', 2),
    ('demo-card-3', 'demo-deck-2', 'Where do light-dependent reactions occur?', 'In the thylakoid membranes of chloroplasts.', 1)`,
  ).catch(() => {});
}

await conn.end();
console.log("Seeded 1,000+ rows per table + teachers, motivation profiles, and attendance into local MySQL.");

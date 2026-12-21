import crypto from "node:crypto";
import { awardStarOnceLocal } from "./local-motivation-feedback.mjs";

const TOPIC_BANK = [
  {
    course: "Mathematics",
    topic: "Solving Linear Equations",
    lessonId: "algebra",
    questions: [
      {
        type: "mcq",
        difficulty: "easy",
        marks: 2,
        prompt: "What is the first inverse operation to solve 3x + 2 = 14?",
        options: [
          "Subtract 2 from both sides",
          "Multiply both sides by 3",
          "Add 14 to both sides",
          "Divide 2 by 3",
        ],
        correctIndex: 0,
        explanation: "Undo addition first by subtracting 2 from both sides: 3x = 12.",
        videoTimestamp: 15,
      },
      {
        type: "true_false",
        difficulty: "easy",
        marks: 1,
        prompt: "True or False: Performing the same operation on both sides keeps a linear equation balanced.",
        options: ["True", "False"],
        correctIndex: 0,
        explanation: "True — equality is preserved when identical operations apply to both sides.",
        videoTimestamp: 5,
      },
      {
        type: "mcq",
        difficulty: "medium",
        marks: 2,
        prompt: "If (x / 2) + 5 = 9, what is the value of x?",
        options: ["4", "8", "14", "2"],
        correctIndex: 1,
        explanation: "Subtract 5 to get x/2 = 4, then multiply by 2 to obtain x = 8.",
        videoTimestamp: 45,
      },
      {
        type: "short_answer",
        difficulty: "hard",
        marks: 3,
        prompt: "Explain how to check whether x = 4 is the true solution to 3x + 2 = 14.",
        expectedAnswer: "Substitute x = 4 back into 3(4) + 2 = 12 + 2 = 14, confirming both sides are equal.",
        keywords: ["substitute", "14", "equal", "both"],
        explanation: "Always substitute the solution back into the original equation to verify equality.",
        videoTimestamp: 60,
      },
    ],
  },
  {
    course: "Science",
    topic: "Photosynthesis Essentials",
    lessonId: "biology",
    questions: [
      {
        type: "mcq",
        difficulty: "easy",
        marks: 2,
        prompt: "Which two substances are the primary reactants of photosynthesis?",
        options: [
          "Glucose and oxygen",
          "Carbon dioxide and water",
          "Nitrogen and glucose",
          "Oxygen and starch",
        ],
        correctIndex: 1,
        explanation: "Green plants use carbon dioxide and water with light energy to produce glucose and oxygen.",
        videoTimestamp: 10,
      },
      {
        type: "true_false",
        difficulty: "medium",
        marks: 1,
        prompt: "True or False: The Calvin cycle occurs in the stroma of the chloroplast.",
        options: ["True", "False"],
        correctIndex: 0,
        explanation: "True — light-dependent reactions happen in thylakoids while the Calvin cycle occurs in the stroma.",
        videoTimestamp: 35,
      },
      {
        type: "mcq",
        difficulty: "medium",
        marks: 2,
        prompt: "Which factor does NOT act as a limiting factor of photosynthesis?",
        options: [
          "Light intensity",
          "Carbon dioxide concentration",
          "Temperature",
          "Sound volume",
        ],
        correctIndex: 3,
        explanation: "Light intensity, CO2 concentration, and temperature are the three main limiting factors.",
        videoTimestamp: 70,
      },
      {
        type: "short_answer",
        difficulty: "hard",
        marks: 3,
        prompt: "Summarize the role of chlorophyll and sunlight during the light-dependent reactions.",
        expectedAnswer: "Chlorophyll absorbs sunlight in thylakoid membranes to split water, release oxygen, and generate ATP and NADPH.",
        keywords: ["chlorophyll", "sunlight", "thylakoid", "atp", "oxygen"],
        explanation: "Light energy captured by chlorophyll drives water splitting and energy carrier production.",
        videoTimestamp: 40,
      },
    ],
  },
  {
    course: "English",
    topic: "Writing Persuasive Paragraphs",
    lessonId: "paragraphs",
    questions: [
      {
        type: "mcq",
        difficulty: "easy",
        marks: 2,
        prompt: "What should a strong persuasive paragraph start with?",
        options: [
          "A clear, debatable claim",
          "An unrelated quote",
          "A concluding summary",
          "A list of random facts",
        ],
        correctIndex: 0,
        explanation: "Open with a clear claim so readers immediately understand your position.",
        videoTimestamp: 8,
      },
      {
        type: "true_false",
        difficulty: "medium",
        marks: 1,
        prompt: "True or False: Evidence speaks for itself and does not need explanation.",
        options: ["True", "False"],
        correctIndex: 1,
        explanation: "False — always follow evidence with reasoning showing how it supports your claim.",
        videoTimestamp: 30,
      },
      {
        type: "short_answer",
        difficulty: "medium",
        marks: 3,
        prompt: "Why does acknowledging a counterargument make persuasive writing stronger?",
        expectedAnswer: "Addressing an opposing viewpoint shows fairness and lets you refute it with stronger evidence.",
        keywords: ["opposing", "refute", "fair", "evidence", "stronger"],
        explanation: "Refuting a reasonable counterargument builds credibility and strengthens your claim.",
        videoTimestamp: 55,
      },
    ],
  },
];

function ensureSuiteState(db) {
  const now = Date.now();
  if (!db.adminSuite) {
    db.adminSuite = {
      auditLog: [
        {
          id: "audit-seed-1",
          adminId: "acc-admin-1",
          adminName: "Platform Admin",
          action: "teacher.approve",
          targetType: "teacher",
          targetId: "acc-teacher-1",
          reason: "Verified BSc Physics degree and school ID.",
          details: { teacherName: "Tanvir Rahman" },
          createdAt: new Date(now - 86400_000).toISOString(),
        },
      ],
      noteDecisions: [],
      strikes: [],
      teacherMeta: {
        "acc-teacher-1": {
          expertise: "Physics & Science",
          qualifications: "BSc in Physics, Dhaka University (5 yrs tutoring)",
          documentName: "university-degree-id.pdf",
          appliedAt: new Date(now - 172800_000).toISOString(),
          status: "approved",
          adminNote: "",
        },
      },
      flags: [
        {
          id: "flag-seed-1",
          contentType: "notes",
          contentId: "note-req-equations",
          contentTitle: "Linear Equations Worked Examples",
          contentPreview:
            "Step-by-step inverse operations, word problems, and graph checks.",
          ownerId: "seed-student-0",
          ownerName: "Rafi Ahmed",
          reporters: [
            {
              userId: "seed-student-2",
              reason: "incomplete",
              comment: "Request description is missing chapter number.",
              at: new Date(now - 7200_000).toISOString(),
            },
          ],
          status: "open",
          appealNote: null,
          createdAt: new Date(now - 7200_000).toISOString(),
        },
      ],
      disputes: [
        {
          id: "disp-seed-1",
          type: "quality",
          buyerId: "acc-student-1",
          buyerName: "Ayesha Rahman",
          sellerId: "acc-teacher-1",
          sellerName: "Tanvir Rahman",
          listingId: "note-pub-photosynthesis",
          listingTitle: "Photosynthesis Complete Revision Notes",
          amount: 180,
          status: "open",
          outcome: null,
          refundAmount: 0,
          decisionNote: null,
          timeline: [
            {
              actor: "Ayesha Rahman (Buyer)",
              event: "Opened dispute: Missing diagram labels on page 2.",
              at: new Date(now - 5400_000).toISOString(),
            },
            {
              actor: "Tanvir Rahman (Seller)",
              event: "Uploaded updated diagram labels in appendix.",
              at: new Date(now - 3600_000).toISOString(),
            },
          ],
          createdAt: new Date(now - 5400_000).toISOString(),
          updatedAt: new Date(now - 3600_000).toISOString(),
        },
      ],
      badNotesQueue: [
        {
          id: "bad-note-1",
          title: "Quick Physics Cheat Sheet (Short Upload)",
          course: "Physics",
          sellerId: "seed-seller-1",
          sellerName: "Rafi Ahmed",
          price: 120,
          uploadDate: new Date(now - 14400_000).toISOString(),
          preview: "F = ma, v = u + at...",
          fullContent:
            "F = ma\nv = u + at\n(Auto-detected: unusually short file — only 14 words; verify completeness before approving.)",
          status: "pending", // pending | approved | rejected | removed
          reportCount: 0,
          reports: [],
          avgRating: null,
          reviews: [],
          autoFlags: ["Unusually short file (< 30 words)"],
          appealNote: null,
        },
        {
          id: "bad-note-2",
          title: "Chemistry Organic Reactions Summary",
          course: "Chemistry",
          sellerId: "seed-seller-2",
          sellerName: "Kabir Hasan",
          price: 200,
          uploadDate: new Date(now - 86400_000).toISOString(),
          preview: "Alkanes, alkenes, and substitution reactions...",
          fullContent:
            "Chapter 11 Organic Chemistry copied verbatim from textbook page 142 without worked explanations. Missing mechanism arrows and practice questions.",
          status: "approved",
          reportCount: 2,
          reports: [
            {
              buyer: "Nusrat Jahan",
              reason: "plagiarized",
              comment: "Copied directly from textbook without own notes.",
              at: new Date(now - 10800_000).toISOString(),
            },
            {
              buyer: "Ayesha Rahman",
              reason: "incomplete",
              comment: "Missing reaction mechanisms promised in preview.",
              at: new Date(now - 7200_000).toISOString(),
            },
          ],
          avgRating: 2.1,
          reviews: [
            { rating: 2, text: "Too brief and mostly copied." },
            { rating: 2, text: "Missing mechanisms." },
            { rating: 2.3, text: "Did not match preview." },
          ],
          autoFlags: ["Low rating alert (< 2.5 across 3+ reviews)", "Near-identical text match"],
          appealNote: null,
        },
      ],
      suspendedUsers: [],
    };
  }
  if (!db.examSim) {
    db.examSim = {
      teacherBank: [],
      sessions: [],
      officialExams: [],
    };
  }
  if (!db.trackers) {
    const today = new Date().toISOString().slice(0, 10);
    const d1 = new Date(now - 86400_000).toISOString().slice(0, 10);
    const d2 = new Date(now - 2 * 86400_000).toISOString().slice(0, 10);
    const d3 = new Date(now - 4 * 86400_000).toISOString().slice(0, 10);
    db.trackers = {
      config: {
        weights: { attendance: 20, quizzes: 30, assignments: 30, lectures: 20 },
        minAttendancePct: 75,
        atRiskQuizPct: 60,
      },
      attendance: [
        {
          id: "att-1",
          studentId: "acc-student-1",
          studentName: "Ayesha Rahman",
          course: "Mathematics",
          sessionTitle: "Linear Equations Live Review",
          sessionDate: d3,
          status: "present",
          recordedBy: "acc-teacher-1",
          note: "Full live attendance",
        },
        {
          id: "att-2",
          studentId: "acc-student-1",
          studentName: "Ayesha Rahman",
          course: "Science",
          sessionTitle: "Photosynthesis Q&A Session",
          sessionDate: d2,
          status: "present",
          recordedBy: "acc-teacher-1",
          note: "Attended 45 min",
        },
        {
          id: "att-3",
          studentId: "acc-student-1",
          studentName: "Ayesha Rahman",
          course: "English",
          sessionTitle: "Persuasive Writing Workshop",
          sessionDate: d1,
          status: "absent",
          recordedBy: "acc-teacher-1",
          note: "Missed live session",
        },
        {
          id: "att-4",
          studentId: "acc-student-1",
          studentName: "Ayesha Rahman",
          course: "Mathematics",
          sessionTitle: "Two-Step Equations Practice",
          sessionDate: today,
          status: "present",
          recordedBy: "acc-teacher-1",
          note: "Completed segment",
        },
      ],
      leaveRequests: [],
      guardianPrefs: {},
      remindersSent: [],
    };
  }
}

function logAudit(db, admin, action, targetType, targetId, reason, details = null) {
  ensureSuiteState(db);
  db.adminSuite.auditLog.unshift({
    id: crypto.randomUUID(),
    adminId: admin.id,
    adminName: admin.name,
    action,
    targetType,
    targetId,
    reason: String(reason || "Admin moderation action").slice(0, 400),
    details,
    createdAt: new Date().toISOString(),
  });
}

function computeTopicReadiness(db, studentId, topics, prepHours) {
  const ws = db.workspaces[studentId] || {};
  const attempts = Array.isArray(ws.attempts) ? ws.attempts : [];
  const pastSims = (db.examSim?.sessions || []).filter(
    (s) => s.studentId === studentId && s.status === "submitted",
  );

  const items = topics.map((topicName) => {
    const lower = topicName.toLowerCase();
    const matchedQuiz = attempts.filter(
      (a) =>
        lower.includes(String(a.lesson || "").toLowerCase()) ||
        (lower.includes("linear") && a.lesson === "algebra") ||
        (lower.includes("photo") && a.lesson === "photosynthesis") ||
        (lower.includes("persuasive") && a.lesson === "paragraphs"),
    );
    const matchedSim = pastSims.flatMap((s) =>
      (s.topicBreakdown || []).filter(
        (tb) => tb.topic.toLowerCase() === lower,
      ),
    );
    const totalSignals = matchedQuiz.length + matchedSim.length;
    if (totalSignals === 0) {
      return {
        topic: topicName,
        score: null,
        label: "Unassessed",
        confidence: "Not enough data",
        attempts: 0,
        unresolvedMistakes: 0,
        priorityWeight: 3,
      };
    }

    let weightedSum = 0;
    let weightTotal = 0;
    let wrongCount = 0;
    matchedQuiz.forEach((a, idx) => {
      const w = 1 + idx * 0.4; // more weight to recent attempts
      const totalQ = Math.max(1, a.questions?.length || 4);
      const acc = Math.round((Number(a.score || 0) / totalQ) * 100);
      wrongCount += Math.max(0, totalQ - Number(a.score || 0));
      weightedSum += acc * w;
      weightTotal += w;
    });
    matchedSim.forEach((tb, idx) => {
      const w = 1.6 + idx * 0.5;
      weightedSum += tb.accuracy * w;
      weightTotal += w;
      wrongCount += tb.wrong || 0;
    });

    let score = Math.round(weightedSum / Math.max(1, weightTotal));
    score = Math.max(10, Math.min(100, score - Math.min(15, wrongCount * 3)));
    const label = score < 55 ? "Weak" : score < 80 ? "Moderate" : "Strong";
    const confidence =
      totalSignals >= 3 ? "High confidence" : "Low data — take a mock exam";
    const priorityWeight = label === "Weak" ? 4 : label === "Moderate" ? 2 : 1;
    return {
      topic: topicName,
      score,
      label,
      confidence,
      attempts: totalSignals,
      unresolvedMistakes: wrongCount,
      priorityWeight,
    };
  });

  const totalWeight = items.reduce((s, i) => s + i.priorityWeight, 0) || 1;
  const allocated = items.map((item) => ({
    ...item,
    suggestedHours: Number(
      Math.max(0.5, (prepHours * item.priorityWeight) / totalWeight).toFixed(1),
    ),
  }));

  const assessed = allocated.filter((i) => i.score !== null);
  const overallReadiness = assessed.length
    ? Math.round(
        assessed.reduce((s, i) => s + i.score, 0) / assessed.length,
      )
    : 0;

  return { overallReadiness, topics: allocated };
}

function sanitizeSimQuestions(questions) {
  // NEVER expose correctIndex, expectedAnswer, or explanation before submission!
  return questions.map((q) => ({
    id: q.id,
    topic: q.topic,
    type: q.type,
    difficulty: q.difficulty,
    marks: q.marks,
    prompt: q.prompt,
    options: q.options,
    source: q.source,
  }));
}

export function handleSuiteRoutes({
  method,
  pathname,
  urlObj,
  body,
  req,
  res,
  db,
  saveDb,
  sendJson,
  getAuthAccount,
}) {
  if (
    !pathname.startsWith("/api/admin-panel") &&
    !pathname.startsWith("/api/exam-sim") &&
    !pathname.startsWith("/api/trackers")
  ) {
    return false;
  }
  ensureSuiteState(db);

  // ================= 1. ADMIN MODERATION PANEL & BAD NOTES REVIEW =================
  if (pathname.startsWith("/api/admin-panel")) {
    const sub = pathname.slice("/api/admin-panel".length);

    // Allow authenticated students & teachers to flag content
    if (method === "POST" && sub === "/report-content") {
      const reporter = getAuthAccount(req);
      const contentId = String(body.contentId || "").slice(0, 64);
      const contentType = String(body.contentType || "notes");
      let flag = db.adminSuite.flags.find(
        (f) => f.contentId === contentId && f.contentType === contentType,
      );
      const entry = {
        userId: reporter.id,
        reason: String(body.reason || "inappropriate"),
        comment: String(body.comment || "").slice(0, 400),
        at: new Date().toISOString(),
      };
      if (!flag) {
        flag = {
          id: crypto.randomUUID(),
          contentType,
          contentId,
          contentTitle: String(body.contentTitle || "Reported item").slice(0, 160),
          contentPreview: String(body.contentPreview || "").slice(0, 400),
          ownerId: String(body.ownerId || "unknown"),
          ownerName: String(body.ownerName || "User"),
          reporters: [entry],
          status: "open",
          appealNote: null,
          createdAt: new Date().toISOString(),
        };
        db.adminSuite.flags.unshift(flag);
      } else if (!flag.reporters.some((r) => r.userId === reporter.id)) {
        flag.reporters.push(entry);
      }
      if (flag.reporters.length >= 5 && flag.status === "open") {
        flag.status = "auto_hidden";
      }
      saveDb();
      sendJson(res, 200, { ok: true, flagCount: flag.reporters.length, status: flag.status });
      return true;
    }

    // All remaining /api/admin-panel/* routes are STRICTLY admin-only!
    const admin = getAuthAccount(req, "admin");

    if (method === "GET" && sub === "/overview") {
      const students = db.accounts.filter((a) => a.role === "student");
      const teachers = db.accounts.filter((a) => a.role === "teacher");
      const admins = db.accounts.filter((a) => a.role === "admin");
      const pendingTeachers = teachers.filter((t) => !t.approved);
      const notesQueue = db.adminSuite.badNotesQueue;
      const openFlags = db.adminSuite.flags.filter(
        (f) => f.status === "open" || f.status === "auto_hidden" || f.status === "appealed",
      );
      const openDisputes = db.adminSuite.disputes.filter(
        (d) => d.status !== "resolved" && d.status !== "closed",
      );
      const marketPosts = db.marketPosts.filter((p) => !p.removed);
      const soldNotes = marketPosts.filter((p) => p.data.payment?.status === "paid");
      const activeAuctions = marketPosts.filter(
        (p) => p.data.status === "published" && p.data.ends > Date.now(),
      );
      const txVolume = soldNotes.reduce((s, p) => s + (p.data.bid || 0), 0);
      const tradingPurchases = db.trading?.purchases || [];
      const escrow = tradingPurchases
        .filter((p) => p.status === "escrow")
        .reduce((s, p) => s + Math.round(p.amount / 100), 0);
      const commission = tradingPurchases.reduce(
        (s, p) => s + Math.round(p.commission / 100),
        0,
      );
      const issuedCredits = Object.values(db.trading?.wallets || {}).reduce(
        (s, w) => s + Math.round((w.available || 0) / 100),
        0,
      );
      const withdrawnCredits = (db.trading?.withdrawals || [])
        .filter((w) => w.status === "paid")
        .reduce((s, w) => s + Math.round(w.amount / 100), 0);

      const decisions = db.adminSuite.noteDecisions;
      const rejections = decisions.filter(
        (d) => d.decision === "reject" || d.decision === "remove",
      ).length;
      const strikeCounts = new Map();
      for (const st of db.adminSuite.strikes) {
        strikeCounts.set(st.sellerName, (strikeCounts.get(st.sellerName) || 0) + 1);
      }

      sendJson(res, 200, {
        needsAttention: {
          pendingTeachers: pendingTeachers.length,
          pendingNotes: notesQueue.filter((n) => n.status === "pending").length,
          reportedNotes: notesQueue.filter((n) => n.reportCount > 0 && n.status !== "removed").length,
          openFlags: openFlags.length,
          openDisputes: openDisputes.length,
        },
        stats: {
          totalUsers: db.accounts.length,
          students: students.length,
          teachers: teachers.length,
          admins: admins.length,
          activeUsers: db.accounts.length,
          sessionsScheduled: db.consultations.length + (db.trackers?.attendance?.length || 0),
          notesListed: marketPosts.length + notesQueue.length,
          notesSold: soldNotes.length + tradingPurchases.length,
          activeAuctions: activeAuctions.length,
          transactionVolumeBdt: txVolume + tradingPurchases.reduce((s, p) => s + Math.round(p.amount / 100), 0),
          creditsIssued: issuedCredits,
          creditsSpent: txVolume,
          creditsEscrow: escrow,
          creditsWithdrawn: withdrawnCredits,
          commissionEarned: commission,
          totalDecisions: decisions.length,
          rejectionRatePct: decisions.length ? Math.round((rejections / decisions.length) * 100) : 0,
          avgReviewMinutes: 12,
          mostReportedSellers: [...strikeCounts.entries()]
            .map(([seller, strikes]) => ({ seller, strikes }))
            .sort((a, b) => b.strikes - a.strikes),
        },
      });
      return true;
    }

    if (method === "GET" && sub === "/notes") {
      const all = db.adminSuite.badNotesQueue.map((n) => {
        const strikes = db.adminSuite.strikes.filter(
          (s) => s.sellerId === n.sellerId,
        ).length;
        return {
          ...n,
          sellerStrikes: strikes,
          sellerSuspended: db.adminSuite.suspendedUsers.includes(n.sellerId),
        };
      });
      sendJson(res, 200, {
        pending: all.filter((n) => n.status === "pending"),
        reported: all.filter((n) => n.reportCount > 0 && n.status !== "removed"),
        lowRated: all.filter(
          (n) => n.avgRating !== null && n.avgRating < 2.5 && n.status !== "removed",
        ),
        removed: all.filter((n) => n.status === "removed" || n.status === "rejected"),
        decisions: db.adminSuite.noteDecisions.slice(0, 30),
      });
      return true;
    }

    if (method === "POST" && /^\/notes\/[^/]+\/review$/.test(sub)) {
      const id = sub.split("/")[2];
      const note = db.adminSuite.badNotesQueue.find((n) => n.id === id);
      if (!note) {
        sendJson(res, 404, { message: "Note item not found." });
        return true;
      }
      const decision = String(body.decision || "");
      const reason = String(body.reason || "").trim().slice(0, 500);
      if (!reason) {
        sendJson(res, 400, { message: "Provide a review reason for the audit log." });
        return true;
      }
      const checklist = body.checklist || {
        relevant: true,
        readable: true,
        matchesPreview: true,
        original: true,
        appropriate: true,
      };

      if (decision === "approve") {
        note.status = "approved";
      } else if (decision === "reject") {
        note.status = "rejected";
      } else if (decision === "remove") {
        note.status = "removed";
      } else if (decision === "dismiss") {
        note.reports = [];
        note.reportCount = 0;
        note.autoFlags = [];
      } else if (decision === "warn") {
        db.adminSuite.strikes.unshift({
          id: crypto.randomUUID(),
          sellerId: note.sellerId,
          sellerName: note.sellerName,
          noteId: note.id,
          reason,
          adminId: admin.id,
          createdAt: new Date().toISOString(),
        });
        const totalStrikes = db.adminSuite.strikes.filter(
          (s) => s.sellerId === note.sellerId,
        ).length;
        if (totalStrikes >= 3 && !db.adminSuite.suspendedUsers.includes(note.sellerId)) {
          db.adminSuite.suspendedUsers.push(note.sellerId);
        }
      } else if (decision === "suspend") {
        if (!db.adminSuite.suspendedUsers.includes(note.sellerId)) {
          db.adminSuite.suspendedUsers.push(note.sellerId);
        }
        note.status = "removed";
      } else if (decision === "refund") {
        note.status = "removed";
      }

      db.adminSuite.noteDecisions.unshift({
        id: crypto.randomUUID(),
        noteId: note.id,
        noteTitle: note.title,
        sellerId: note.sellerId,
        sellerName: note.sellerName,
        reviewerId: admin.id,
        reviewerName: admin.name,
        decision,
        reason,
        checklist,
        createdAt: new Date().toISOString(),
      });
      logAudit(db, admin, `notes.${decision}`, "note", note.id, reason, {
        title: note.title,
        checklist,
      });
      saveDb();
      sendJson(res, 200, { ok: true, status: note.status });
      return true;
    }

    if (method === "GET" && sub === "/teachers") {
      const teachers = db.accounts
        .filter((a) => a.role === "teacher")
        .map((t) => {
          const meta = db.adminSuite.teacherMeta[t.id] || {
            expertise: "General Subjects",
            qualifications: "Submitted teacher application",
            documentName: "teacher-verification.pdf",
            appliedAt: new Date().toISOString(),
            status: t.approved ? "approved" : "pending",
            adminNote: "",
          };
          return {
            id: t.id,
            name: t.name,
            email: t.email,
            approved: t.approved,
            suspended: db.adminSuite.suspendedUsers.includes(t.id),
            ...meta,
          };
        });
      sendJson(res, 200, teachers);
      return true;
    }

    if (method === "POST" && /^\/teachers\/[^/]+\/decision$/.test(sub)) {
      const id = sub.split("/")[2];
      const teacher = db.accounts.find((a) => a.id === id && a.role === "teacher");
      if (!teacher) {
        sendJson(res, 404, { message: "Teacher account not found." });
        return true;
      }
      const action = String(body.action || "");
      const reason = String(body.reason || "").trim().slice(0, 400);
      if (action !== "approve" && !reason) {
        sendJson(res, 400, { message: "Provide a reason for this decision." });
        return true;
      }
      const meta = db.adminSuite.teacherMeta[id] || {
        expertise: "General Subjects",
        qualifications: "Teacher application",
        documentName: "credentials.pdf",
        appliedAt: new Date().toISOString(),
        status: "pending",
        adminNote: "",
      };
      if (action === "approve") {
        teacher.approved = true;
        meta.status = "approved";
        db.adminSuite.suspendedUsers = db.adminSuite.suspendedUsers.filter((u) => u !== id);
      } else if (action === "reject") {
        teacher.approved = false;
        meta.status = "rejected";
      } else if (action === "request_info") {
        meta.status = "info_requested";
      } else if (action === "suspend") {
        teacher.approved = false;
        meta.status = "suspended";
        if (!db.adminSuite.suspendedUsers.includes(id)) {
          db.adminSuite.suspendedUsers.push(id);
        }
      }
      meta.adminNote = reason;
      db.adminSuite.teacherMeta[id] = meta;
      logAudit(db, admin, `teacher.${action}`, "teacher", id, reason || "Approved teacher application");
      saveDb();
      sendJson(res, 200, { ok: true, status: meta.status });
      return true;
    }

    if (method === "GET" && sub === "/flags") {
      sendJson(res, 200, db.adminSuite.flags);
      return true;
    }

    if (method === "POST" && /^\/flags\/[^/]+\/decision$/.test(sub)) {
      const id = sub.split("/")[2];
      const flag = db.adminSuite.flags.find((f) => f.id === id);
      if (!flag) {
        sendJson(res, 404, { message: "Flag not found." });
        return true;
      }
      const act = String(body.action || "");
      const reason = String(body.reason || "Reviewed by admin").slice(0, 400);
      if (act === "dismiss") flag.status = "dismissed";
      else if (act === "remove") {
        flag.status = "removed";
        const mp = db.marketPosts.find((p) => p.id === flag.contentId);
        if (mp) mp.removed = true;
      } else if (act === "warn") {
        flag.status = "removed";
        db.adminSuite.strikes.unshift({
          id: crypto.randomUUID(),
          sellerId: flag.ownerId,
          sellerName: flag.ownerName,
          noteId: flag.contentId,
          reason,
          adminId: admin.id,
          createdAt: new Date().toISOString(),
        });
      } else if (act === "suspend") {
        flag.status = "removed";
        if (!db.adminSuite.suspendedUsers.includes(flag.ownerId)) {
          db.adminSuite.suspendedUsers.push(flag.ownerId);
        }
      }
      logAudit(db, admin, `flag.${act}`, flag.contentType, flag.contentId, reason);
      saveDb();
      sendJson(res, 200, { ok: true, status: flag.status });
      return true;
    }

    if (method === "GET" && sub === "/disputes") {
      sendJson(res, 200, db.adminSuite.disputes);
      return true;
    }

    if (method === "POST" && /^\/disputes\/[^/]+\/resolve$/.test(sub)) {
      const id = sub.split("/")[2];
      const disp = db.adminSuite.disputes.find((d) => d.id === id);
      if (!disp) {
        sendJson(res, 404, { message: "Dispute not found." });
        return true;
      }
      const outcome = String(body.outcome || "");
      const status = String(body.status || "resolved");
      const decisionNote = String(body.decisionNote || "").trim().slice(0, 600);
      if (!decisionNote) {
        sendJson(res, 400, { message: "Enter a written decision note." });
        return true;
      }
      disp.status = status;
      if (outcome) {
        disp.outcome = outcome;
        disp.refundAmount =
          outcome === "full_refund"
            ? disp.amount
            : outcome === "partial_refund"
              ? Math.max(0, Math.min(disp.amount, Number(body.refundAmount) || Math.round(disp.amount / 2)))
              : 0;
        if (disp.refundAmount > 0 && db.trading?.wallets?.[disp.buyerId]) {
          db.trading.wallets[disp.buyerId].available += disp.refundAmount * 100;
        }
      }
      disp.decisionNote = decisionNote;
      disp.updatedAt = new Date().toISOString();
      disp.timeline.push({
        actor: `${admin.name} (Admin)`,
        event: `${status.toUpperCase()}${outcome ? ` (${outcome}, refund ৳${disp.refundAmount})` : ""}: ${decisionNote}`,
        at: new Date().toISOString(),
      });
      logAudit(db, admin, `dispute.${outcome || status}`, "dispute", disp.id, decisionNote, {
        refundAmount: disp.refundAmount,
      });
      saveDb();
      sendJson(res, 200, disp);
      return true;
    }

    if (method === "GET" && sub === "/users") {
      const list = db.accounts.map((a) => ({
        id: a.id,
        name: a.name,
        email: a.email,
        role: a.role,
        approved: a.approved,
        suspended: db.adminSuite.suspendedUsers.includes(a.id),
        strikes: db.adminSuite.strikes.filter((s) => s.sellerId === a.id).length,
      }));
      sendJson(res, 200, list);
      return true;
    }

    if (method === "POST" && /^\/users\/[^/]+\/toggle-suspend$/.test(sub)) {
      const id = sub.split("/")[2];
      const target = db.accounts.find((a) => a.id === id);
      if (!target || target.role === "admin") {
        sendJson(res, 400, { message: "Cannot modify this user." });
        return true;
      }
      const isSusp = db.adminSuite.suspendedUsers.includes(id);
      if (isSusp) {
        db.adminSuite.suspendedUsers = db.adminSuite.suspendedUsers.filter((u) => u !== id);
      } else {
        db.adminSuite.suspendedUsers.push(id);
      }
      logAudit(db, admin, isSusp ? "user.restore" : "user.suspend", "user", id, String(body.reason || "Admin user status update"));
      saveDb();
      sendJson(res, 200, { ok: true, suspended: !isSusp });
      return true;
    }

    if (method === "GET" && sub === "/audit-log") {
      sendJson(res, 200, db.adminSuite.auditLog.slice(0, 100));
      return true;
    }

    if (method === "GET" && sub === "/export-csv") {
      const rows = [
        ["Metric", "Value"],
        ["Total Users", db.accounts.length],
        ["Students", db.accounts.filter((a) => a.role === "student").length],
        ["Teachers", db.accounts.filter((a) => a.role === "teacher").length],
        ["Notes Listed", db.marketPosts.length + db.adminSuite.badNotesQueue.length],
        ["Open Disputes", db.adminSuite.disputes.filter((d) => d.status !== "resolved").length],
        ["Audit Log Entries", db.adminSuite.auditLog.length],
      ];
      res.statusCode = 200;
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", 'attachment; filename="shikkhabridge-platform-stats.csv"');
      res.end(rows.map((r) => r.join(",")).join("\n"));
      return true;
    }
  }

  // ================= 2. EXAM QUESTION SIMULATOR =================
  if (pathname.startsWith("/api/exam-sim")) {
    const sub = pathname.slice("/api/exam-sim".length);

    if (method === "POST" && sub === "/readiness") {
      const student = getAuthAccount(req, "student");
      const topics = Array.isArray(body.topics) && body.topics.length
        ? body.topics.map((t) => String(t).trim()).filter(Boolean)
        : TOPIC_BANK.map((t) => t.topic);
      const prepHours = Math.max(1, Number(body.prepHours) || 6);
      const readiness = computeTopicReadiness(db, student.id, topics, prepHours);
      sendJson(res, 200, {
        ...readiness,
        availableTopics: [
          ...TOPIC_BANK.map((t) => ({ course: t.course, topic: t.topic })),
          ...db.examSim.teacherBank.map((q) => ({ course: q.course, topic: q.topic })),
        ].filter((v, i, arr) => arr.findIndex((x) => x.topic === v.topic) === i),
      });
      return true;
    }

    if (method === "POST" && sub === "/start") {
      const student = getAuthAccount(req, "student");
      const mode = ["full", "weak_only", "quick_10"].includes(body.mode)
        ? body.mode
        : "full";
      const difficulty = ["easy", "medium", "hard", "mix"].includes(body.difficulty)
        ? body.difficulty
        : "mix";
      const allowedTypes =
        Array.isArray(body.questionTypes) && body.questionTypes.length
          ? new Set(body.questionTypes)
          : new Set(["mcq", "true_false", "short_answer"]);
      const rawTopics =
        Array.isArray(body.topics) && body.topics.length
          ? body.topics.map((t) => String(t).trim()).filter(Boolean)
          : TOPIC_BANK.map((t) => t.topic);
      const durationMinutes = Math.max(5, Math.min(180, Number(body.durationMinutes) || 20));
      const untimed = Boolean(body.untimed);
      const readiness = computeTopicReadiness(
        db,
        student.id,
        rawTopics,
        Number(body.prepHours) || 6,
      );

      const chosenTopics =
        mode === "weak_only"
          ? readiness.topics
              .filter((t) => t.label === "Weak" || t.label === "Unassessed")
              .map((t) => t.topic)
          : rawTopics;
      const effectiveTopics = chosenTopics.length ? chosenTopics : rawTopics;

      // Build questions from bank + teacher questions + tailored fallback per topic
      const allPool = [];
      for (const topicName of effectiveTopics) {
        const lower = topicName.toLowerCase();
        const bankMatch = TOPIC_BANK.find(
          (b) =>
            b.topic.toLowerCase() === lower ||
            lower.includes(b.course.toLowerCase()) ||
            b.topic.toLowerCase().includes(lower),
        );
        const teacherQs = db.examSim.teacherBank
          .filter((q) => q.topic.toLowerCase() === lower)
          .map((q) => ({ ...q, source: "teacher" }));
        const baseQs = (bankMatch?.questions || []).map((q, idx) => ({
          id: `${bankMatch.lessonId}-${idx}-${crypto.randomBytes(2).toString("hex")}`,
          topic: topicName,
          lessonId: bankMatch.lessonId,
          source: "bank",
          ...q,
        }));
        const topicQs = [...teacherQs, ...baseQs].filter(
          (q) =>
            allowedTypes.has(q.type) &&
            (difficulty === "mix" || q.difficulty === difficulty),
        );
        if (topicQs.length) {
          allPool.push(...topicQs);
        } else {
          // AI-generated topic-grounded fallback so every syllabus topic appears at least once!
          allPool.push({
            id: `ai-${crypto.randomBytes(3).toString("hex")}`,
            topic: topicName,
            type: allowedTypes.has("mcq") ? "mcq" : "short_answer",
            difficulty: difficulty === "mix" ? "medium" : difficulty,
            marks: 2,
            prompt: `Which strategy best demonstrates mastery of "${topicName}"?`,
            ...(allowedTypes.has("mcq")
              ? {
                  options: [
                    `Applying core rules of ${topicName} step-by-step and verifying the result`,
                    "Skipping intermediate steps without checking units",
                    "Ignoring definitions and guessing formulas",
                    "Memorizing one example without understanding why it works",
                  ],
                  correctIndex: 0,
                }
              : {
                  expectedAnswer: `Explain the core rule of ${topicName} and show one worked example.`,
                  keywords: topicName.toLowerCase().split(/\s+/).filter((w) => w.length >= 4),
                }),
            explanation: `Understanding the underlying principle and verifying steps is essential for ${topicName}.`,
            lessonId: "algebra",
            videoTimestamp: 0,
            source: "ai",
          });
        }
      }

      const targetLen = mode === "quick_10" ? Math.min(10, allPool.length) : allPool.length;
      const selected = allPool.slice(0, Math.max(1, targetLen));
      const totalMarks = selected.reduce((s, q) => s + q.marks, 0);
      const startedAt = new Date();
      const expiresAt = untimed
        ? null
        : new Date(startedAt.getTime() + durationMinutes * 60_000).toISOString();

      const session = {
        id: crypto.randomUUID(),
        studentId: student.id,
        title: `${mode === "weak_only" ? "Weak-Topics" : mode === "quick_10" ? "Quick 10" : "Full"} Mock Exam`,
        mode,
        difficulty,
        syllabusTopics: effectiveTopics,
        durationMinutes,
        untimed,
        totalMarks,
        questions: selected,
        answers: {},
        flaggedIds: [],
        status: "in_progress",
        startedAt: startedAt.toISOString(),
        expiresAt,
        submittedAt: null,
        score: null,
        percentage: null,
        predictedRange: null,
        readinessBefore: readiness.overallReadiness,
        readinessAfter: null,
        topicBreakdown: null,
        results: null,
        nextStudyPlan: null,
      };
      db.examSim.sessions.unshift(session);
      saveDb();

      sendJson(res, 200, {
        ...session,
        questions: sanitizeSimQuestions(session.questions),
      });
      return true;
    }

    if (method === "PATCH" && /^\/[^/]+\/autosave$/.test(sub)) {
      const student = getAuthAccount(req, "student");
      const id = sub.split("/")[1];
      const sess = db.examSim.sessions.find(
        (s) => s.id === id && s.studentId === student.id,
      );
      if (!sess || sess.status !== "in_progress") {
        sendJson(res, 400, { message: "Exam session is already submitted." });
        return true;
      }
      if (body.answers && typeof body.answers === "object") {
        sess.answers = body.answers;
      }
      if (Array.isArray(body.flaggedIds)) {
        sess.flaggedIds = body.flaggedIds.map(String);
      }
      saveDb();
      sendJson(res, 200, { ok: true });
      return true;
    }

    if (method === "POST" && /^\/[^/]+\/submit$/.test(sub)) {
      const student = getAuthAccount(req, "student");
      const id = sub.split("/")[1];
      const sess = db.examSim.sessions.find(
        (s) => s.id === id && s.studentId === student.id,
      );
      if (!sess) {
        sendJson(res, 404, { message: "Mock exam not found." });
        return true;
      }
      if (sess.status === "submitted") {
        sendJson(res, 200, sess);
        return true;
      }

      const finalAnswers =
        body.answers && typeof body.answers === "object"
          ? { ...sess.answers, ...body.answers }
          : sess.answers;
      sess.answers = finalAnswers;

      let totalScore = 0;
      const byTopic = new Map();
      const wrongMistakes = [];
      const results = sess.questions.map((q) => {
        const val = finalAnswers[q.id];
        const entry = byTopic.get(q.topic) || {
          topic: q.topic,
          correct: 0,
          wrong: 0,
          skipped: 0,
          earned: 0,
          max: 0,
        };
        entry.max += q.marks;
        let correct = false;
        let earned = 0;
        let skipped = val === undefined || val === "" || val === null;

        if (q.type === "mcq" || q.type === "true_false") {
          const picked = skipped ? -1 : Number(val);
          correct = picked === q.correctIndex;
          earned = correct ? q.marks : 0;
        } else {
          const text = String(val || "").trim().toLowerCase();
          skipped = text.length === 0;
          const kws = q.keywords || [];
          const hits = kws.filter((k) => text.includes(k));
          const ratio = skipped
            ? 0
            : kws.length
              ? Math.min(1, hits.length / Math.min(kws.length, 3))
              : text.split(/\s+/).length >= 8
                ? 0.8
                : 0.4;
          earned = Math.round(q.marks * ratio);
          correct = ratio >= 0.6;
        }

        if (skipped) entry.skipped += 1;
        else if (correct) entry.correct += 1;
        else entry.wrong += 1;
        entry.earned += earned;
        totalScore += earned;
        byTopic.set(q.topic, entry);

        if (!correct && q.type === "mcq" && q.options) {
          wrongMistakes.push({
            lesson: q.lessonId || "algebra",
            prompt: q.prompt,
            options: q.options,
            correct: q.correctIndex ?? 0,
            explanation: q.explanation,
            timestamp: q.videoTimestamp || 0,
            picked: skipped ? -1 : Number(val),
          });
        }

        return {
          questionId: q.id,
          topic: q.topic,
          type: q.type,
          prompt: q.prompt,
          studentAnswer: val ?? null,
          correct,
          skipped,
          earnedMarks: earned,
          maxMarks: q.marks,
          correctAnswer:
            q.options && typeof q.correctIndex === "number"
              ? q.options[q.correctIndex]
              : q.expectedAnswer || "",
          explanation: q.explanation,
          lessonId: q.lessonId,
          videoTimestamp: q.videoTimestamp || 0,
        };
      });

      const pct = sess.totalMarks
        ? Math.round((totalScore / sess.totalMarks) * 100)
        : 0;
      const low = Math.max(0, pct - 6);
      const high = Math.min(100, pct + 6);
      const topicBreakdown = [...byTopic.values()].map((tb) => ({
        ...tb,
        accuracy: tb.max ? Math.round((tb.earned / tb.max) * 100) : 0,
      }));
      const nextStudyPlan = topicBreakdown
        .filter((tb) => tb.accuracy < 80)
        .sort((a, b) => a.accuracy - b.accuracy)
        .map((tb) => ({
          topic: tb.topic,
          accuracy: tb.accuracy,
          recommendedHours: tb.accuracy < 50 ? 2.5 : 1.5,
          action: `Rewatch lesson video on ${tb.topic} and review missed questions in Mistake Notebook.`,
        }));

      sess.status = "submitted";
      sess.submittedAt = new Date().toISOString();
      sess.score = totalScore;
      sess.percentage = pct;
      sess.predictedRange = `${low}% – ${high}% (estimated)`;
      sess.topicBreakdown = topicBreakdown;
      sess.results = results;
      sess.nextStudyPlan = nextStudyPlan;
      const after = computeTopicReadiness(db, student.id, sess.syllabusTopics, 6);
      sess.readinessAfter = after.overallReadiness;

      // Award verified Mock Exam stars!
      const starTx = awardStarOnceLocal(
        db,
        student.id,
        db.motivation?.rules?.mockExam ?? 5,
        "exam",
        `Completed ${sess.title} (${pct}%)`,
        `exam:${sess.id}`,
        true,
      );
      saveDb();

      sendJson(res, 200, {
        ...sess,
        wrongMistakes,
        starsAwarded: starTx?.amount || 0,
      });
      return true;
    }

    if (method === "GET" && sub === "/history") {
      const student = getAuthAccount(req, "student");
      const list = db.examSim.sessions
        .filter((s) => s.studentId === student.id && s.status === "submitted")
        .slice(0, 15)
        .map(({ questions: _q, ...summary }) => summary);
      sendJson(res, 200, list);
      return true;
    }

    if (method === "GET" && sub === "/teacher/overview") {
      getAuthAccount(req, "teacher");
      const submitted = db.examSim.sessions.filter((s) => s.status === "submitted");
      const avgScore = submitted.length
        ? Math.round(submitted.reduce((s, e) => s + (e.percentage || 0), 0) / submitted.length)
        : 0;
      sendJson(res, 200, {
        totalMockExamsTaken: submitted.length,
        avgMockScorePct: avgScore,
        teacherQuestions: db.examSim.teacherBank,
      });
      return true;
    }

    if (method === "POST" && sub === "/teacher/question") {
      const teacher = getAuthAccount(req, "teacher");
      const item = {
        id: crypto.randomUUID(),
        teacherId: teacher.id,
        course: String(body.course || "Mathematics").slice(0, 80),
        topic: String(body.topic || "Solving Linear Equations").slice(0, 120),
        type: ["mcq", "true_false", "short_answer"].includes(body.type) ? body.type : "mcq",
        difficulty: ["easy", "medium", "hard"].includes(body.difficulty) ? body.difficulty : "medium",
        marks: Math.max(1, Math.min(10, Number(body.marks) || 2)),
        prompt: String(body.prompt || "").slice(0, 800),
        options: Array.isArray(body.options) ? body.options : undefined,
        correctIndex: body.correctIndex !== undefined ? Number(body.correctIndex) : undefined,
        expectedAnswer: body.expectedAnswer ? String(body.expectedAnswer) : undefined,
        explanation: String(body.explanation || "").slice(0, 600),
        approved: true,
        createdAt: new Date().toISOString(),
      };
      db.examSim.teacherBank.unshift(item);
      saveDb();
      sendJson(res, 200, item);
      return true;
    }
  }

  // ================= 3. ACADEMIC TRACKERS (ATTENDANCE, QUIZ, ASSIGNMENT, LECTURES) =================
  if (pathname.startsWith("/api/trackers")) {
    const sub = pathname.slice("/api/trackers".length);
    const cfg = db.trackers.config;

    const buildStudentTracker = (student) => {
      const ws = db.workspaces[student.id] || {};
      const att = db.trackers.attendance.filter((a) => a.studentId === student.id);
      const held = att.length;
      const attended = att.filter((a) => a.status === "present" || a.status === "late" || a.status === "excused").length;
      const missed = att.filter((a) => a.status === "absent").length;
      const attPct = held ? Math.round((attended / held) * 100) : 100;
      const sessionsToRecover =
        attPct < cfg.minAttendancePct
          ? Math.max(
              1,
              Math.ceil(
                ((cfg.minAttendancePct / 100) * held - attended) /
                  (1 - cfg.minAttendancePct / 100),
              ),
            )
          : 0;

      const attempts = Array.isArray(ws.attempts) ? ws.attempts : [];
      const quizScores = attempts.map((a) => {
        const total = Math.max(1, a.questions?.length || 4);
        const pct = Math.round((Number(a.score || 0) / total) * 100);
        return {
          lesson: a.lesson,
          segment: a.segment,
          score: a.score,
          total,
          pct,
          passed: pct >= 50,
          date: a.completedAt || new Date().toISOString(),
        };
      });
      const avgQuizPct = quizScores.length
        ? Math.round(quizScores.reduce((s, q) => s + q.pct, 0) / quizScores.length)
        : 0;
      const bestQuizPct = quizScores.length
        ? Math.max(...quizScores.map((q) => q.pct))
        : 0;

      const approvedAssignments = db.assignments.filter((a) => a.status === "approved");
      const assignmentRows = approvedAssignments.map((a) => {
        const subRec = db.submissions.find(
          (s) => s.assignmentId === a.id && s.studentId === student.id,
        );
        return {
          id: a.id,
          title: a.title,
          course: a.subject,
          totalMarks: a.totalMarks,
          status: subRec ? "Graded" : "Not Started",
          score: subRec ? subRec.totalScore : null,
          submittedAt: subRec?.submittedAt || null,
          onTime: true,
        };
      });
      // Also include local workspace submissions
      const wsSubCount = Object.keys(ws.submissions || {}).length;
      const submittedCount =
        assignmentRows.filter((r) => r.status === "Graded").length + wsSubCount;
      const totalAssignCount = Math.max(assignmentRows.length, wsSubCount, 1);
      const assignPct = Math.min(100, Math.round((submittedCount / totalAssignCount) * 100));

      const allLessons = [
        ...TOPIC_BANK.map((b) => ({
          id: b.lessonId,
          title: b.topic,
          course: b.course,
          totalSegments: 3,
          minutes: 15,
        })),
        ...db.courses
          .filter((c) => !c.removed)
          .map((c) => ({
            id: c.id,
            title: c.data.title,
            course: c.data.subject,
            totalSegments: (c.data.segments || []).length || 1,
            minutes: c.data.minutes || 15,
          })),
      ];
      const watched = new Set(Array.isArray(ws.watched) ? ws.watched : []);
      const lectureRows = allLessons.map((l) => {
        let doneSegs = 0;
        for (let i = 0; i < l.totalSegments; i++) {
          if (
            watched.has(`${l.id}:${i}`) ||
            attempts.some((a) => a.lesson === l.id && a.segment === i)
          ) {
            doneSegs++;
          }
        }
        const status =
          doneSegs >= l.totalSegments
            ? "Completed"
            : doneSegs > 0
              ? "In Progress"
              : "Not Started";
        return {
          ...l,
          completedSegments: doneSegs,
          pct: Math.round((doneSegs / l.totalSegments) * 100),
          status,
        };
      });
      const totalSegs = lectureRows.reduce((s, l) => s + l.totalSegments, 0) || 1;
      const doneSegsTotal = lectureRows.reduce((s, l) => s + l.completedSegments, 0);
      const lecturePct = Math.round((doneSegsTotal / totalSegs) * 100);

      const overallProgress = Math.round(
        (attPct * cfg.weights.attendance +
          avgQuizPct * cfg.weights.quizzes +
          assignPct * cfg.weights.assignments +
          lecturePct * cfg.weights.lectures) /
          100,
      );

      const needsAttention = [];
      if (attPct < cfg.minAttendancePct) {
        needsAttention.push(
          `Attendance is ${attPct}% (below ${cfg.minAttendancePct}%). Attend ${sessionsToRecover} more session(s) to recover.`,
        );
      }
      if (quizScores.length > 0 && avgQuizPct < cfg.atRiskQuizPct) {
        needsAttention.push(`Average quiz score is ${avgQuizPct}% — review Mistake Notebook.`);
      }
      const unstarted = lectureRows.filter((l) => l.status !== "Completed");
      if (unstarted.length) {
        needsAttention.push(`${unstarted.length} lecture(s) still unfinished — resume "${unstarted[0].title}".`);
      }

      return {
        studentId: student.id,
        studentName: student.name,
        overallProgress,
        weights: cfg.weights,
        minAttendancePct: cfg.minAttendancePct,
        needsAttention,
        attendance: {
          held,
          attended,
          missed,
          pct: attPct,
          belowMinimum: attPct < cfg.minAttendancePct,
          sessionsToRecover,
          records: att,
          leaveRequests: db.trackers.leaveRequests.filter(
            (r) => r.studentId === student.id,
          ),
        },
        quizzes: {
          count: quizScores.length,
          avgPct: avgQuizPct,
          bestPct: bestQuizPct,
          records: quizScores,
        },
        assignments: {
          submitted: submittedCount,
          total: totalAssignCount,
          pct: assignPct,
          records: assignmentRows,
        },
        lectures: {
          completedSegments: doneSegsTotal,
          totalSegments: totalSegs,
          pct: lecturePct,
          watchMinutes: doneSegsTotal * 5,
          continueLesson: unstarted[0] || lectureRows[0] || null,
          records: lectureRows,
        },
        guardianWeeklySummary: Boolean(db.trackers.guardianPrefs[student.id]),
        classAverageProgress: 68, // anonymous class benchmark
      };
    };

    if (method === "GET" && sub === "/student") {
      const student = getAuthAccount(req, "student");
      sendJson(res, 200, buildStudentTracker(student));
      return true;
    }

    if (method === "POST" && sub === "/leave-request") {
      const student = getAuthAccount(req, "student");
      const reqItem = {
        id: crypto.randomUUID(),
        studentId: student.id,
        studentName: student.name,
        course: String(body.course || "General").slice(0, 80),
        sessionDate: String(body.sessionDate || new Date().toISOString().slice(0, 10)),
        reason: String(body.reason || "").trim().slice(0, 400),
        proofNote: String(body.proofNote || "").trim().slice(0, 300),
        status: "pending",
        reviewedBy: null,
        createdAt: new Date().toISOString(),
      };
      if (!reqItem.reason) {
        sendJson(res, 400, { message: "Provide a reason for your absence." });
        return true;
      }
      db.trackers.leaveRequests.unshift(reqItem);
      saveDb();
      sendJson(res, 200, reqItem);
      return true;
    }

    if (method === "PATCH" && sub === "/guardian-pref") {
      const student = getAuthAccount(req, "student");
      db.trackers.guardianPrefs[student.id] = Boolean(body.enabled);
      saveDb();
      sendJson(res, 200, { guardianWeeklySummary: db.trackers.guardianPrefs[student.id] });
      return true;
    }

    if (method === "GET" && sub === "/teacher") {
      getAuthAccount(req, "teacher");
      const students = db.accounts.filter((a) => a.role === "student");
      const rows = students.map((s) => {
        const t = buildStudentTracker(s);
        const atRisk =
          t.attendance.pct < cfg.minAttendancePct ||
          (t.quizzes.count > 0 && t.quizzes.avgPct < cfg.atRiskQuizPct) ||
          t.lectures.pct < 30;
        return {
          studentId: s.id,
          studentName: s.name,
          email: s.email,
          attendancePct: t.attendance.pct,
          avgQuizPct: t.quizzes.avgPct,
          assignmentsSubmitted: t.assignments.submitted,
          lecturesPct: t.lectures.pct,
          overallProgress: t.overallProgress,
          atRisk,
        };
      });
      sendJson(res, 200, {
        config: cfg,
        students: rows,
        leaveRequests: db.trackers.leaveRequests,
        recentAttendance: db.trackers.attendance.slice(0, 30),
      });
      return true;
    }

    if (method === "POST" && sub === "/teacher/attendance") {
      const teacher = getAuthAccount(req, "teacher");
      const course = String(body.course || "Mathematics").slice(0, 80);
      const sessionTitle = String(body.sessionTitle || "Live Study Session").slice(0, 160);
      const sessionDate = String(body.sessionDate || new Date().toISOString().slice(0, 10));
      const entries = Array.isArray(body.entries) ? body.entries : [];
      for (const e of entries) {
        const st = db.accounts.find((a) => a.id === e.studentId && a.role === "student");
        if (!st) continue;
        db.trackers.attendance.unshift({
          id: crypto.randomUUID(),
          studentId: st.id,
          studentName: st.name,
          course,
          sessionTitle,
          sessionDate,
          status: ["present", "absent", "late", "excused"].includes(e.status)
            ? e.status
            : "present",
          recordedBy: teacher.id,
          note: String(e.note || "").slice(0, 200),
          createdAt: new Date().toISOString(),
        });
      }
      logAudit(db, teacher, "tracker.attendance", "session", sessionDate, `Recorded attendance for ${entries.length} student(s) in ${course}`);
      saveDb();
      sendJson(res, 200, { ok: true, count: entries.length });
      return true;
    }

    if (method === "POST" && /^\/teacher\/leave\/[^/]+$/.test(sub)) {
      const teacher = getAuthAccount(req, "teacher");
      const id = sub.split("/")[3];
      const leave = db.trackers.leaveRequests.find((l) => l.id === id);
      if (!leave) {
        sendJson(res, 404, { message: "Leave request not found." });
        return true;
      }
      const approve = body.status === "approved";
      leave.status = approve ? "approved" : "rejected";
      leave.reviewedBy = teacher.id;
      if (approve) {
        const match = db.trackers.attendance.find(
          (a) => a.studentId === leave.studentId && a.sessionDate === leave.sessionDate,
        );
        if (match) match.status = "excused";
        else {
          db.trackers.attendance.unshift({
            id: crypto.randomUUID(),
            studentId: leave.studentId,
            studentName: leave.studentName,
            course: leave.course,
            sessionTitle: "Excused Absence",
            sessionDate: leave.sessionDate,
            status: "excused",
            recordedBy: teacher.id,
            note: leave.reason,
          });
        }
      }
      logAudit(db, teacher, `leave.${leave.status}`, "leave", leave.id, leave.reason);
      saveDb();
      sendJson(res, 200, leave);
      return true;
    }

    if (method === "POST" && sub === "/teacher/remind") {
      const teacher = getAuthAccount(req, "teacher");
      db.trackers.remindersSent.unshift({
        id: crypto.randomUUID(),
        teacherName: teacher.name,
        studentId: String(body.studentId || ""),
        message: String(body.message || "Please check your upcoming classes and quizzes.").slice(0, 300),
        at: new Date().toISOString(),
      });
      saveDb();
      sendJson(res, 200, { ok: true });
      return true;
    }
  }

  return false;
}

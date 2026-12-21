import crypto from "node:crypto";

const DEFAULT_RULES = {
  lectureSegment: 5,
  quiz70Bonus: 2,
  quiz90Bonus: 4,
  firstAttemptBonus: 2,
  assignment: 5,
  assignmentHighGradeBonus: 3,
  attendance: 2,
  mistakeMastered: 2,
  mockExam: 5,
  dailyStreak: 1,
  streak7Bonus: 10,
  streak14Bonus: 20,
  streak30Bonus: 40,
  feedback: 3,
  helpOthers: 3,
  dailyRepeatableCap: 40,
  teacherDailyBonusCap: 25,
  leaderboardEnabled: true,
};

const LEVEL_THRESHOLDS = [
  { name: "Beginner", minStars: 0 },
  { name: "Learner", minStars: 25 },
  { name: "Achiever", minStars: 75 },
  { name: "Scholar", minStars: 160 },
  { name: "Master", minStars: 300 },
];

const FEEDBACK_TAGS = [
  "Easy to follow",
  "Great examples",
  "Too fast",
  "Too slow",
  "Needed more practice problems",
  "Very helpful",
  "Well prepared",
];

const BUNDLED_LESSONS = [
  { id: "algebra", title: "Linear Equations", teacher: "Ms. Farhana Islam" },
  { id: "biology", title: "Photosynthesis", teacher: "Tanvir Rahman" },
  { id: "english", title: "Writing with Purpose", teacher: "Ms. Sadia Noor" },
];

function allCatalogCourses(db) {
  const fromDb = (db.courses || []).map((c) => ({
    id: c.id,
    title: c.data?.title || c.id,
    teacher: c.data?.teacher || "Tanvir Rahman",
    owner: c.owner || null,
  }));
  const seen = new Set(fromDb.map((c) => c.id));
  const merged = [...fromDb];
  for (const b of BUNDLED_LESSONS) {
    if (!seen.has(b.id)) merged.push({ ...b, owner: null });
  }
  return merged;
}

function matchesTutor(reviewTutor, teacherName) {
  const a = String(reviewTutor || "").toLowerCase().replace(/^(mr\.|ms\.|mrs\.|dr\.)\s*/i, "").trim();
  const b = String(teacherName || "").toLowerCase().replace(/^(mr\.|ms\.|mrs\.|dr\.)\s*/i, "").trim();
  return Boolean(a && b && (a === b || a.includes(b) || b.includes(a)));
}

const DEFAULT_FB_SETTINGS = {
  feedbackWindowDays: 14,
  editWindowHours: 48,
  minPublicReviews: 3,
  lowRatingAlertThreshold: 3.0,
  lowRatingAlertMinReviews: 10,
  bannedWords: ["stupid", "idiot", "scam", "fraud", "trash", "hate", "dumb"],
};

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function daysBetween(a, b) {
  return Math.round(
    (new Date(`${b}T00:00:00Z`).getTime() - new Date(`${a}T00:00:00Z`).getTime()) /
      86400000,
  );
}

function clampRating(v, fallback = 4) {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n) || n < 1 || n > 5) return fallback;
  return n;
}

function computeLevel(totalStars) {
  let current = LEVEL_THRESHOLDS[0];
  let next = LEVEL_THRESHOLDS[1];
  for (let i = 0; i < LEVEL_THRESHOLDS.length; i++) {
    if (totalStars >= LEVEL_THRESHOLDS[i].minStars) {
      current = LEVEL_THRESHOLDS[i];
      next = LEVEL_THRESHOLDS[i + 1] || null;
    }
  }
  const span = next ? next.minStars - current.minStars : 1;
  const progressPct = next
    ? Math.min(100, Math.round(((totalStars - current.minStars) / span) * 100))
    : 100;
  return {
    level: current.name,
    nextLevel: next?.name ?? null,
    starsToNext: next ? Math.max(0, next.minStars - totalStars) : 0,
    progressPct,
  };
}

function ensureStore(db) {
  if (!db.motivation) {
    const now = new Date();
    const d1 = new Date(Date.now() - 86400000).toISOString();
    const d2 = new Date(Date.now() - 2 * 86400000).toISOString();
    const t0 = todayKey();
    const t1 = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    const t2 = new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10);
    db.motivation = {
      rules: { ...DEFAULT_RULES },
      transactions: [
        {
          id: "tx-seed-1",
          studentId: "acc-student-1",
          amount: 5,
          source: "lecture",
          reason: "Completed lecture segment (Solving Linear Equations — Part 1)",
          eventKey: "lecture:segment:algebra:0",
          awardedBy: null,
          createdAt: d2,
        },
        {
          id: "tx-seed-2",
          studentId: "acc-student-1",
          amount: 4,
          source: "quiz",
          reason: "90%+ quiz excellence bonus (100%)",
          eventKey: "quiz:90:algebra:0",
          awardedBy: null,
          createdAt: d2,
        },
        {
          id: "tx-seed-3",
          studentId: "acc-student-1",
          amount: 5,
          source: "assignment",
          reason: "Submitted assignment on time (Linear Equations Worksheet)",
          eventKey: "assignment:seed:algebra",
          awardedBy: null,
          createdAt: d1,
        },
        {
          id: "tx-seed-4",
          studentId: "acc-student-1",
          amount: 2,
          source: "attendance",
          reason: "Full attendance recorded (Live Algebra Help Session)",
          eventKey: `attendance:${t1}`,
          awardedBy: null,
          createdAt: d1,
        },
        {
          id: "tx-seed-5",
          studentId: "acc-student-1",
          amount: 2,
          source: "mistake",
          reason: "Mastered mistake in Mistake Notebook",
          eventKey: "mistake:seed:1",
          awardedBy: null,
          createdAt: now.toISOString(),
        },
        {
          id: "tx-seed-6",
          studentId: "acc-student-1",
          amount: 1,
          source: "streak",
          reason: "Daily learning streak (3 days)",
          eventKey: `streak:day:${t0}`,
          awardedBy: null,
          createdAt: now.toISOString(),
        },
      ],
      profiles: {
        "acc-student-1": {
          studentId: "acc-student-1",
          leaderboardOptIn: true,
          currentStreak: 3,
          longestStreak: 3,
          freezeDaysRemaining: 2,
          lastActiveDate: t0,
          activeDates: [t2, t1, t0],
          lastCelebratedLevel: "Beginner",
        },
      },
      challenges: [
        {
          id: "chal-seed-1",
          teacherId: "acc-teacher-1",
          teacherName: "Tanvir Rahman",
          title: "Complete Algebra Unit by Friday",
          description:
            "Pass both segments of Solving Linear Equations and revise your mistakes.",
          rewardStars: 20,
          dueDate: new Date(Date.now() + 4 * 86400000).toISOString().slice(0, 10),
          completedStudentIds: [],
          createdAt: d1,
        },
      ],
    };
  }
  if (!db.motivation.rules) db.motivation.rules = { ...DEFAULT_RULES };
  if (!db.motivation.transactions) db.motivation.transactions = [];
  if (!db.motivation.profiles) db.motivation.profiles = {};
  if (!db.motivation.challenges) db.motivation.challenges = [];

  if (!db.tutorFeedback) {
    const yesterday = new Date(Date.now() - 86400000).toISOString();
    db.tutorFeedback = {
      settings: { ...DEFAULT_FB_SETTINGS },
      reviews: [
        {
          id: "rev-seed-1",
          studentId: "seed-student-2",
          studentName: "Nafis Chowdhury",
          tutorName: "Tanvir Rahman",
          tutorId: "acc-teacher-1",
          lessonId: "algebra",
          lessonTitle: "Solving Linear Equations",
          overallRating: 5,
          categories: {
            clarity: 5,
            subjectKnowledge: 5,
            pace: 4,
            engagement: 5,
            punctuality: 5,
            materials: 5,
          },
          tags: ["Easy to follow", "Great examples", "Well prepared"],
          comment:
            "Step-by-step balancing examples made solving linear equations click immediately.",
          whatWentWrong: null,
          anonymous: false,
          status: "Published",
          flaggedReason: null,
          tutorReply:
            "Thank you! Glad the balancing method helped — keep practicing!",
          tutorReplyAt: yesterday,
          helpfulVoterIds: ["acc-student-1"],
          reports: [],
          createdAt: yesterday,
          updatedAt: yesterday,
        },
      ],
      warnings: [],
    };
  }
  if (!db.tutorFeedback.settings)
    db.tutorFeedback.settings = { ...DEFAULT_FB_SETTINGS };
  if (!db.tutorFeedback.reviews) db.tutorFeedback.reviews = [];
  if (!db.tutorFeedback.warnings) db.tutorFeedback.warnings = [];
}

function ensureProfile(db, studentId) {
  ensureStore(db);
  if (!db.motivation.profiles[studentId]) {
    db.motivation.profiles[studentId] = {
      studentId,
      leaderboardOptIn: true,
      currentStreak: 0,
      longestStreak: 0,
      freezeDaysRemaining: 2,
      lastActiveDate: null,
      activeDates: [],
      lastCelebratedLevel: "Beginner",
    };
  }
  return db.motivation.profiles[studentId];
}

export function awardStarOnceLocal(
  db,
  studentId,
  amount,
  source,
  reason,
  eventKey,
  repeatable = false,
  awardedBy = null,
) {
  ensureStore(db);
  const pts = Math.floor(Number(amount));
  if (!studentId || !Number.isFinite(pts) || pts <= 0) return null;
  const dup = db.motivation.transactions.find(
    (t) => t.studentId === studentId && t.eventKey === eventKey,
  );
  if (dup) return null;

  if (repeatable) {
    const today = todayKey();
    const cap = db.motivation.rules.dailyRepeatableCap ?? 40;
    const todaySum = db.motivation.transactions
      .filter(
        (t) =>
          t.studentId === studentId &&
          String(t.createdAt || "").slice(0, 10) === today,
      )
      .reduce((s, t) => s + t.amount, 0);
    if (todaySum >= cap) return null;
  }

  const tx = {
    id: crypto.randomUUID(),
    studentId,
    amount: pts,
    source,
    reason,
    eventKey,
    awardedBy,
    createdAt: new Date().toISOString(),
  };
  db.motivation.transactions.push(tx);
  return tx;
}

function recordDailyStreakLocal(db, studentId) {
  const profile = ensureProfile(db, studentId);
  const today = todayKey();
  if (profile.lastActiveDate === today) return [];
  if (!profile.lastActiveDate) {
    profile.currentStreak = 1;
  } else {
    const gap = daysBetween(profile.lastActiveDate, today);
    if (gap === 1) profile.currentStreak += 1;
    else if (gap === 2 && profile.freezeDaysRemaining > 0) {
      profile.freezeDaysRemaining -= 1;
      profile.currentStreak += 1;
    } else if (gap > 1) {
      profile.currentStreak = 1;
    }
  }
  profile.longestStreak = Math.max(profile.longestStreak, profile.currentStreak);
  profile.lastActiveDate = today;
  const set = new Set(profile.activeDates || []);
  set.add(today);
  profile.activeDates = Array.from(set).sort().slice(-60);

  const awarded = [];
  const r = db.motivation.rules;
  const dTx = awardStarOnceLocal(
    db,
    studentId,
    r.dailyStreak ?? 1,
    "streak",
    `Daily learning streak (${profile.currentStreak} day${profile.currentStreak === 1 ? "" : "s"})`,
    `streak:day:${today}`,
  );
  if (dTx) awarded.push(dTx);
  if (profile.currentStreak === 7) {
    const tx = awardStarOnceLocal(
      db,
      studentId,
      r.streak7Bonus ?? 10,
      "streak",
      "7-day learning streak bonus!",
      `streak:milestone:7:${today}`,
    );
    if (tx) awarded.push(tx);
  }
  return awarded;
}

export function syncLocalWorkspaceStars(db, studentId, workspace) {
  ensureStore(db);
  const rules = db.motivation.rules;
  const awarded = [];
  const attempts = Array.isArray(workspace?.attempts) ? workspace.attempts : [];
  const attendance = Array.isArray(workspace?.attendance)
    ? workspace.attendance
    : [];
  const submissions =
    workspace?.submissions && typeof workspace.submissions === "object"
      ? workspace.submissions
      : {};

  if (attempts.length || attendance.length || Object.keys(submissions).length) {
    awarded.push(...recordDailyStreakLocal(db, studentId));
  }

  for (const a of attempts) {
    const segKey = `${a.lesson}:${a.segment}`;
    const total = Math.max(1, Number(a.total) || 4);
    const score = Number(a.score) || 0;
    const pct = Math.round((score / total) * 100);
    if (pct >= 50) {
      const tx = awardStarOnceLocal(
        db,
        studentId,
        rules.lectureSegment ?? 5,
        "lecture",
        `Completed lecture segment (${segKey})`,
        `lecture:segment:${segKey}`,
      );
      if (tx) awarded.push(tx);
    }
    if (pct >= 90) {
      const tx = awardStarOnceLocal(
        db,
        studentId,
        rules.quiz90Bonus ?? 4,
        "quiz",
        `90%+ quiz excellence bonus (${pct}%)`,
        `quiz:90:${segKey}`,
      );
      if (tx) awarded.push(tx);
    } else if (pct >= 70) {
      const tx = awardStarOnceLocal(
        db,
        studentId,
        rules.quiz70Bonus ?? 2,
        "quiz",
        `70%+ quiz score bonus (${pct}%)`,
        `quiz:70:${segKey}`,
      );
      if (tx) awarded.push(tx);
    }
  }

  for (const day of attendance) {
    const tx = awardStarOnceLocal(
      db,
      studentId,
      rules.attendance ?? 2,
      "attendance",
      `Full attendance recorded (${day})`,
      `attendance:${day}`,
    );
    if (tx) awarded.push(tx);
  }

  for (const [k, sub] of Object.entries(submissions)) {
    const tx = awardStarOnceLocal(
      db,
      studentId,
      rules.assignment ?? 5,
      "assignment",
      `Submitted assignment (${sub?.title || k})`,
      `assignment:ws:${k}`,
    );
    if (tx) awarded.push(tx);
  }
  return awarded;
}

function sanitizeReview(r, viewerId) {
  return {
    id: r.id,
    tutorName: r.tutorName,
    lessonId: r.lessonId,
    lessonTitle: r.lessonTitle,
    overallRating: r.overallRating,
    categories: r.categories,
    tags: r.tags || [],
    comment: r.comment,
    whatWentWrong: r.whatWentWrong || null,
    anonymous: Boolean(r.anonymous),
    authorLabel: r.anonymous ? "Anonymous Student" : r.studentName,
    isMine: Boolean(viewerId && r.studentId === viewerId),
    status: r.status,
    tutorReply: r.tutorReply || null,
    tutorReplyAt: r.tutorReplyAt || null,
    helpfulCount: (r.helpfulVoterIds || []).length,
    markedHelpful: Boolean(
      viewerId && (r.helpfulVoterIds || []).includes(viewerId),
    ),
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

function detectAbuse(text, bannedWords) {
  const lower = String(text || "").toLowerCase();
  const hit = (bannedWords || []).find(
    (w) => w && lower.includes(w.toLowerCase()),
  );
  return hit ? `Auto-flagged by word filter ("${hit}")` : null;
}

function buildLeaderboard(db, studentId) {
  const rules = db.motivation.rules;
  if (!rules.leaderboardEnabled) {
    return { weekly: [], allTime: [], myAllTimeRank: null, myWeeklyRank: null };
  }
  const students = (db.accounts || []).filter((a) => a.role === "student");
  const weekAgo = Date.now() - 7 * 86400000;
  const rows = students
    .map((s) => {
      const p = ensureProfile(db, s.id);
      if (!p.leaderboardOptIn && s.id !== studentId) return null;
      const mine = db.motivation.transactions.filter((t) => t.studentId === s.id);
      const allTime = mine.reduce((sum, t) => sum + t.amount, 0);
      const weekly = mine
        .filter((t) => new Date(t.createdAt).getTime() >= weekAgo)
        .reduce((sum, t) => sum + t.amount, 0);
      return {
        studentId: s.id,
        name: s.name,
        allTime,
        weekly,
        level: computeLevel(allTime).level,
        isMe: s.id === studentId,
      };
    })
    .filter(Boolean);

  const allSorted = [...rows]
    .sort((a, b) => b.allTime - a.allTime)
    .map((r, i) => ({ ...r, rank: i + 1 }));
  const wkSorted = [...rows]
    .sort((a, b) => b.weekly - a.weekly)
    .map((r, i) => ({ ...r, rank: i + 1 }));
  const myAll = allSorted.find((r) => r.studentId === studentId) || null;
  const myWk = wkSorted.find((r) => r.studentId === studentId) || null;
  const topAll = allSorted.slice(0, 10);
  if (myAll && !topAll.some((r) => r.studentId === studentId)) topAll.push(myAll);
  const topWk = wkSorted.slice(0, 10);
  if (myWk && !topWk.some((r) => r.studentId === studentId)) topWk.push(myWk);
  return {
    allTime: topAll,
    weekly: topWk,
    myAllTimeRank: myAll?.rank ?? null,
    myWeeklyRank: myWk?.rank ?? null,
  };
}

export function handleMotivationAndFeedback({
  method,
  pathname,
  body,
  req,
  res,
  db,
  saveDb,
  sendJson,
  getAuthAccount,
}) {
  ensureStore(db);

  // ================= MOTIVATION (PROGRESS TO STARS) =================
  if (pathname.startsWith("/api/motivation")) {
    const sub = pathname.slice("/api/motivation".length);

    if (method === "GET" && sub === "/me") {
      const student = getAuthAccount(req, "student");
      const profile = ensureProfile(db, student.id);
      const rules = db.motivation.rules;
      const allTx = db.motivation.transactions
        .filter((t) => t.studentId === student.id)
        .slice()
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      const totalStars = allTx.reduce((s, t) => s + t.amount, 0);
      const lvl = computeLevel(totalStars);
      const justLeveledUp = profile.lastCelebratedLevel !== lvl.level;
      if (justLeveledUp) {
        profile.lastCelebratedLevel = lvl.level;
        saveDb();
      }
      const breakdown = {
        lecture: 0,
        quiz: 0,
        assignment: 0,
        attendance: 0,
        mistake: 0,
        streak: 0,
        other: 0,
      };
      for (const tx of allTx) {
        if (tx.source in breakdown) breakdown[tx.source] += tx.amount;
        else breakdown.other += tx.amount;
      }
      const weeklyTrend = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
        const stars = allTx
          .filter((t) => String(t.createdAt).slice(0, 10) === d)
          .reduce((s, t) => s + t.amount, 0);
        weeklyTrend.push({ label: d.slice(5), stars });
      }
      const monthlyTrend = [];
      for (let w = 3; w >= 0; w--) {
        const end = Date.now() - w * 7 * 86400000;
        const start = end - 7 * 86400000;
        const stars = allTx
          .filter((t) => {
            const ms = new Date(t.createdAt).getTime();
            return ms >= start && ms < end;
          })
          .reduce((s, t) => s + t.amount, 0);
        monthlyTrend.push({ label: `Week ${4 - w}`, stars });
      }
      const today = todayKey();
      const todayTx = allTx.filter((t) => String(t.createdAt).slice(0, 10) === today);
      const lectureCount = allTx.filter((t) => t.source === "lecture").length;
      const mistakeCount = allTx.filter((t) => t.source === "mistake").length;
      const attendanceCount = allTx.filter((t) => t.source === "attendance").length;
      const badges = [
        {
          id: "first-quiz",
          name: "First Quiz Passed",
          description: "Complete your first lecture segment quiz",
          earned: lectureCount >= 1,
        },
        {
          id: "mistakes-10",
          name: "10 Mistakes Mastered",
          description: "Master 10 items from your Mistake Notebook",
          earned: mistakeCount >= 10,
        },
        {
          id: "streak-7",
          name: "7-Day Streak",
          description: "Stay active for 7 consecutive days",
          earned: profile.longestStreak >= 7,
        },
        {
          id: "attendance-5",
          name: "Perfect Attendance",
          description: "Attend 5 full sessions",
          earned: attendanceCount >= 5,
        },
        {
          id: "scholar",
          name: "Rising Scholar",
          description: "Earn 160 total stars",
          earned: totalStars >= 160,
        },
      ];
      const todaysGoals = [
        {
          id: "goal-lecture",
          title: "Finish 1 lecture segment",
          rewardStars: rules.lectureSegment,
          completed: todayTx.some((t) => t.source === "lecture"),
        },
        {
          id: "goal-mistake",
          title: "Revise mistakes in Mistake Notebook",
          rewardStars: rules.mistakeMastered,
          completed: todayTx.some((t) => t.source === "mistake"),
        },
        {
          id: "goal-feedback",
          title: "Rate a tutor after a completed lecture",
          rewardStars: rules.feedback,
          completed: todayTx.some((t) => t.source === "feedback"),
        },
      ];
      const message = lvl.nextLevel
        ? `You are ${lvl.starsToNext} stars away from ${lvl.nextLevel}!`
        : "You have reached Master level — keep inspiring the class!";

      sendJson(res, 200, {
        totalStars,
        ...lvl,
        justLeveledUp,
        message,
        streak: {
          current: profile.currentStreak,
          longest: profile.longestStreak,
          freezeDaysRemaining: profile.freezeDaysRemaining,
          activeDates: profile.activeDates || [],
        },
        leaderboardOptIn: profile.leaderboardOptIn,
        leaderboardEnabled: rules.leaderboardEnabled,
        leaderboard: buildLeaderboard(db, student.id),
        breakdown,
        weeklyTrend,
        monthlyTrend,
        todaysGoals,
        badges,
        challenges: db.motivation.challenges,
        history: allTx.slice(0, 80),
        rules,
      });
      return true;
    }

    if (method === "PUT" && sub === "/privacy") {
      const student = getAuthAccount(req, "student");
      const profile = ensureProfile(db, student.id);
      profile.leaderboardOptIn = Boolean(body?.leaderboardOptIn);
      saveDb();
      sendJson(res, 200, { leaderboardOptIn: profile.leaderboardOptIn });
      return true;
    }

    if (method === "GET" && sub === "/teacher") {
      getAuthAccount(req, "teacher");
      const students = (db.accounts || []).filter((a) => a.role === "student");
      const weekAgo = Date.now() - 7 * 86400000;
      const twoWeeksAgo = Date.now() - 14 * 86400000;
      const rows = students.map((s) => {
        const p = ensureProfile(db, s.id);
        const mine = db.motivation.transactions.filter(
          (t) => t.studentId === s.id,
        );
        const totalStars = mine.reduce((sum, t) => sum + t.amount, 0);
        const thisWeek = mine
          .filter((t) => new Date(t.createdAt).getTime() >= weekAgo)
          .reduce((sum, t) => sum + t.amount, 0);
        const prevWeek = mine
          .filter((t) => {
            const ms = new Date(t.createdAt).getTime();
            return ms >= twoWeeksAgo && ms < weekAgo;
          })
          .reduce((sum, t) => sum + t.amount, 0);
        return {
          studentId: s.id,
          name: s.name,
          email: s.email,
          totalStars,
          level: computeLevel(totalStars).level,
          thisWeekStars: thisWeek,
          deltaStars: thisWeek - prevWeek,
          streak: p.currentStreak || 0,
        };
      });
      const classTotalStars = rows.reduce((s, r) => s + r.totalStars, 0);
      const avgWeeklyStars = rows.length
        ? Math.round(
            (rows.reduce((s, r) => s + r.thisWeekStars, 0) / rows.length) * 10,
          ) / 10
        : 0;
      sendJson(res, 200, {
        classTotalStars,
        avgWeeklyStars,
        studentCount: rows.length,
        teacherDailyBonusCap: db.motivation.rules.teacherDailyBonusCap ?? 25,
        students: [...rows].sort((a, b) => b.totalStars - a.totalStars),
        mostImproved: [...rows]
          .sort((a, b) => b.deltaStars - a.deltaStars)
          .slice(0, 5),
        fallingActivity: rows.filter(
          (r) => r.deltaStars < 0 || r.thisWeekStars === 0,
        ),
        challenges: db.motivation.challenges,
      });
      return true;
    }

    if (method === "POST" && sub === "/teacher/bonus") {
      const teacher = getAuthAccount(req, "teacher");
      const studentId = String(body?.studentId || "");
      const amount = Math.floor(Number(body?.amount));
      const reason = String(body?.reason || "").trim();
      if (!studentId || amount < 1 || amount > 20 || !reason) {
        sendJson(res, 400, {
          message: "Provide student, bonus stars (1–20), and a short reason.",
        });
        return true;
      }
      const today = todayKey();
      const cap = db.motivation.rules.teacherDailyBonusCap ?? 25;
      const givenToday = db.motivation.transactions
        .filter(
          (t) =>
            t.awardedBy === teacher.id &&
            String(t.createdAt).slice(0, 10) === today,
        )
        .reduce((s, t) => s + t.amount, 0);
      if (givenToday + amount > cap) {
        sendJson(res, 400, {
          message: `Daily bonus limit (${cap} stars) exceeded.`,
        });
        return true;
      }
      const tx = awardStarOnceLocal(
        db,
        studentId,
        amount,
        "teacher_bonus",
        `Teacher bonus (${teacher.name}): ${reason}`,
        `bonus:${teacher.id}:${studentId}:${Date.now()}`,
        false,
        teacher.id,
      );
      saveDb();
      sendJson(res, 200, { transaction: tx });
      return true;
    }

    if (method === "POST" && sub === "/teacher/challenges") {
      const teacher = getAuthAccount(req, "teacher");
      const title = String(body?.title || "").trim();
      if (!title) {
        sendJson(res, 400, { message: "Challenge title is required." });
        return true;
      }
      const challenge = {
        id: crypto.randomUUID(),
        teacherId: teacher.id,
        teacherName: teacher.name,
        title,
        description: String(body?.description || "").trim(),
        rewardStars: Math.min(50, Math.max(5, Number(body?.rewardStars) || 15)),
        dueDate: String(body?.dueDate || todayKey()),
        completedStudentIds: [],
        createdAt: new Date().toISOString(),
      };
      db.motivation.challenges.unshift(challenge);
      saveDb();
      sendJson(res, 200, challenge);
      return true;
    }

    const awardChalMatch = sub.match(/^\/teacher\/challenges\/([^/]+)\/award$/);
    if (method === "POST" && awardChalMatch) {
      const teacher = getAuthAccount(req, "teacher");
      const chal = db.motivation.challenges.find(
        (c) => c.id === awardChalMatch[1],
      );
      if (!chal) {
        sendJson(res, 404, { message: "Challenge not found." });
        return true;
      }
      const sid = String(body?.studentId || "");
      if (sid && !chal.completedStudentIds.includes(sid)) {
        chal.completedStudentIds.push(sid);
        awardStarOnceLocal(
          db,
          sid,
          chal.rewardStars,
          "challenge",
          `Completed class challenge: ${chal.title}`,
          `challenge:${chal.id}`,
          false,
          teacher.id,
        );
        saveDb();
      }
      sendJson(res, 200, chal);
      return true;
    }

    if (method === "GET" && sub === "/admin/config") {
      getAuthAccount(req, "admin");
      sendJson(res, 200, db.motivation.rules);
      return true;
    }

    if (method === "PUT" && sub === "/admin/config") {
      getAuthAccount(req, "admin");
      db.motivation.rules = {
        ...db.motivation.rules,
        ...Object.fromEntries(
          Object.entries(body || {}).filter(([, v]) => v !== undefined),
        ),
      };
      saveDb();
      sendJson(res, 200, db.motivation.rules);
      return true;
    }
  }

  // ================= TUTOR FEEDBACK =================
  if (pathname.startsWith("/api/feedback")) {
    const sub = pathname.slice("/api/feedback".length);
    const settings = db.tutorFeedback.settings;

    if (method === "GET" && sub === "/student") {
      const student = getAuthAccount(req, "student");
      const ws = db.workspaces?.[student.id] || {};
      const attempts = Array.isArray(ws.attempts) ? ws.attempts : [];
      const completedIds = new Set(attempts.map((a) => String(a.lesson)));
      // Ensure seeded demo lecture is eligible if student has any seeded lecture star
      const hasSeedLecture = db.motivation.transactions.some(
        (t) => t.studentId === student.id && t.eventKey === "lecture:segment:algebra:0",
      );
      if (hasSeedLecture) completedIds.add("algebra");

      const courses = allCatalogCourses(db);
      const myRaw = db.tutorFeedback.reviews
        .filter((r) => r.studentId === student.id)
        .slice()
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      const eligible = courses
        .filter((c) => completedIds.has(c.id))
        .map((c) => ({
          lessonId: c.id,
          lessonTitle: c.title,
          tutorName: c.teacher,
          alreadyReviewed: myRaw.some((r) => r.lessonId === c.id),
        }));
      const editCutoffMs = (settings.editWindowHours ?? 48) * 3600000;
      sendJson(res, 200, {
        eligibleLectures: eligible,
        pendingReminders: eligible.filter((e) => !e.alreadyReviewed),
        myReviews: myRaw.map((r) => ({
          ...sanitizeReview(r, student.id),
          canEdit: Date.now() - new Date(r.createdAt).getTime() <= editCutoffMs,
        })),
        availableTags: FEEDBACK_TAGS,
        settings: {
          editWindowHours: settings.editWindowHours,
          feedbackWindowDays: settings.feedbackWindowDays,
        },
      });
      return true;
    }

    if (method === "POST" && (sub === "" || sub === "/")) {
      const student = getAuthAccount(req, "student");
      const lessonId = String(body?.lessonId || "");
      const ws = db.workspaces?.[student.id] || {};
      const attempts = Array.isArray(ws.attempts) ? ws.attempts : [];
      const hasAttempt = attempts.some((a) => String(a.lesson) === lessonId);
      const hasSeed =
        lessonId === "algebra" &&
        db.motivation.transactions.some(
          (t) =>
            t.studentId === student.id &&
            t.eventKey === "lecture:segment:algebra:0",
        );
      if (!hasAttempt && !hasSeed) {
        sendJson(res, 403, {
          message:
            "You can only rate a tutor after completing at least one segment of their lecture.",
        });
        return true;
      }
      const course = allCatalogCourses(db).find((c) => c.id === lessonId);
      if (!course) {
        sendJson(res, 400, { message: "Lecture not found." });
        return true;
      }
      const tutorName = course.teacher || "Tanvir Rahman";
      const lessonTitle = course.title || course.id;
      const dup = db.tutorFeedback.reviews.find(
        (r) =>
          r.studentId === student.id &&
          r.lessonId === lessonId &&
          r.tutorName === tutorName,
      );
      if (dup) {
        sendJson(res, 400, {
          message: "You have already submitted feedback for this lecture.",
        });
        return true;
      }
      const overallRating = clampRating(body?.overallRating, 0);
      if (overallRating < 1 || overallRating > 5) {
        sendJson(res, 400, {
          message: "Overall star rating (1–5) is required.",
        });
        return true;
      }
      const comment = String(body?.comment || "").trim().slice(0, 1000);
      const whatWentWrong =
        overallRating <= 2
          ? String(body?.whatWentWrong || "").trim().slice(0, 600)
          : null;
      if (overallRating <= 2 && !whatWentWrong) {
        sendJson(res, 400, {
          message:
            "For ratings of 2 stars or below, please share briefly what went wrong.",
        });
        return true;
      }
      const flaggedReason = detectAbuse(
        `${comment} ${whatWentWrong || ""}`,
        settings.bannedWords,
      );
      const cat = body?.categories || {};
      const now = new Date().toISOString();
      const review = {
        id: crypto.randomUUID(),
        studentId: student.id,
        studentName: student.name,
        tutorName,
        tutorId: course.owner || null,
        lessonId: course.id,
        lessonTitle,
        overallRating,
        categories: {
          clarity: clampRating(cat.clarity, overallRating),
          subjectKnowledge: clampRating(cat.subjectKnowledge, overallRating),
          pace: clampRating(cat.pace, overallRating),
          engagement: clampRating(cat.engagement, overallRating),
          punctuality: clampRating(cat.punctuality, overallRating),
          materials: clampRating(cat.materials, overallRating),
        },
        tags: Array.isArray(body?.tags)
          ? body.tags.filter((t) => FEEDBACK_TAGS.includes(t))
          : [],
        comment,
        whatWentWrong,
        anonymous: Boolean(body?.anonymous),
        status: flaggedReason ? "Pending" : "Published",
        flaggedReason,
        tutorReply: null,
        tutorReplyAt: null,
        helpfulVoterIds: [],
        reports: [],
        createdAt: now,
        updatedAt: now,
      };
      db.tutorFeedback.reviews.unshift(review);
      const starTx = awardStarOnceLocal(
        db,
        student.id,
        db.motivation.rules.feedback ?? 3,
        "feedback",
        `Submitted tutor feedback for ${lessonTitle}`,
        `feedback:${review.id}`,
      );
      saveDb();
      sendJson(res, 200, {
        review: sanitizeReview(review, student.id),
        starsAwarded: starTx?.amount || 0,
        heldForModeration: Boolean(flaggedReason),
      });
      return true;
    }

    if (method === "GET" && sub === "/teacher") {
      const teacher = getAuthAccount(req, "teacher");
      const all = db.tutorFeedback.reviews.filter(
        (r) => matchesTutor(r.tutorName, teacher.name) && r.status === "Published",
      );
      const avg = all.length
        ? Math.round(
            (all.reduce((s, r) => s + r.overallRating, 0) / all.length) * 10,
          ) / 10
        : 0;
      const keys = [
        "clarity",
        "subjectKnowledge",
        "pace",
        "engagement",
        "punctuality",
        "materials",
      ];
      const categoryAverages = Object.fromEntries(
        keys.map((k) => [
          k,
          all.length
            ? Math.round(
                (all.reduce((s, r) => s + (r.categories?.[k] || r.overallRating), 0) /
                  all.length) *
                  10,
              ) / 10
            : 0,
        ]),
      );
      const tagMap = new Map();
      for (const r of all) {
        for (const t of r.tags || []) tagMap.set(t, (tagMap.get(t) || 0) + 1);
      }
      const insights = [];
      const recent6 = all.slice(0, 6);
      const fastCount = recent6.filter((r) => (r.tags || []).includes("Too fast")).length;
      if (fastCount >= 2) {
        insights.push(
          `Students say the pace is too fast in ${fastCount} of the last ${recent6.length} sessions.`,
        );
      }
      if (!insights.length && all.length > 0) {
        insights.push("Students rate your explanations and examples highly.");
      }
      sendJson(res, 200, {
        tutorName: teacher.name,
        averageRating: avg,
        reviewCount: all.length,
        categoryAverages,
        tagSummary: Array.from(tagMap.entries()).map(([tag, count]) => ({
          tag,
          count,
        })),
        insights,
        reviews: all.map((r) => sanitizeReview(r)),
      });
      return true;
    }

    if (method === "GET" && sub === "/admin") {
      getAuthAccount(req, "admin");
      const all = db.tutorFeedback.reviews;
      const published = all.filter((r) => r.status === "Published");
      const avg = published.length
        ? Math.round(
            (published.reduce((s, r) => s + r.overallRating, 0) /
              published.length) *
              10,
          ) / 10
        : 0;
      const replied = published.filter((r) => Boolean(r.tutorReply)).length;
      const queue = all
        .filter(
          (r) =>
            r.status === "Pending" ||
            Boolean(r.flaggedReason) ||
            (r.reports || []).length > 0,
        )
        .map((r) => ({
          id: r.id,
          studentName: r.studentName,
          tutorName: r.tutorName,
          lessonTitle: r.lessonTitle,
          overallRating: r.overallRating,
          comment: r.comment,
          flaggedReason: r.flaggedReason,
          status: r.status,
          reportCount: (r.reports || []).length,
        }));
      sendJson(res, 200, {
        settings,
        stats: {
          totalReviews: all.length,
          publishedReviews: published.length,
          flaggedReviews: queue.length,
          averageTutorRating: avg,
          tutorResponseRate: published.length
            ? Math.round((replied / published.length) * 100)
            : 0,
        },
        flaggedTutors: [],
        queue,
      });
      return true;
    }

    if (method === "PUT" && sub === "/admin/config") {
      getAuthAccount(req, "admin");
      db.tutorFeedback.settings = {
        ...db.tutorFeedback.settings,
        ...Object.fromEntries(
          Object.entries(body || {}).filter(([, v]) => v !== undefined),
        ),
      };
      saveDb();
      sendJson(res, 200, db.tutorFeedback.settings);
      return true;
    }

    const adminModMatch = sub.match(/^\/admin\/([^/]+)\/moderate$/);
    if (method === "POST" && adminModMatch) {
      const admin = getAuthAccount(req, "admin");
      const rev = db.tutorFeedback.reviews.find((r) => r.id === adminModMatch[1]);
      if (!rev) {
        sendJson(res, 404, { message: "Review not found." });
        return true;
      }
      const action = body?.action;
      if (action === "approve") {
        rev.status = "Published";
        rev.flaggedReason = null;
        rev.reports = [];
      } else if (action === "hide") {
        rev.status = "Hidden";
      } else if (action === "remove") {
        rev.status = "Removed";
      } else if (action === "warn") {
        rev.status = "Hidden";
        db.tutorFeedback.warnings.push({
          id: crypto.randomUUID(),
          studentId: rev.studentId,
          adminId: admin.id,
          reason: String(body?.reason || "Inappropriate review language"),
          createdAt: new Date().toISOString(),
        });
      }
      rev.updatedAt = new Date().toISOString();
      saveDb();
      sendJson(res, 200, { ok: true, status: rev.status });
      return true;
    }

    const tutorPubMatch = sub.match(/^\/tutor\/(.+)$/);
    if (method === "GET" && tutorPubMatch) {
      const tutorName = decodeURIComponent(tutorPubMatch[1]);
      let viewerId;
      try {
        viewerId = getAuthAccount(req).id;
      } catch {
        viewerId = undefined;
      }
      const pub = db.tutorFeedback.reviews.filter(
        (r) => r.tutorName === tutorName && r.status === "Published",
      );
      const avg = pub.length
        ? Math.round(
            (pub.reduce((s, r) => s + r.overallRating, 0) / pub.length) * 10,
          ) / 10
        : null;
      sendJson(res, 200, {
        tutorName,
        reviewCount: pub.length,
        averageRating: pub.length >= (settings.minPublicReviews ?? 3) ? avg : null,
        minPublicReviews: settings.minPublicReviews ?? 3,
        topTags: [],
        reviews: pub.map((r) => sanitizeReview(r, viewerId)),
      });
      return true;
    }

    const replyMatch = sub.match(/^\/([^/]+)\/reply$/);
    if (method === "POST" && replyMatch) {
      const teacher = getAuthAccount(req, "teacher");
      const rev = db.tutorFeedback.reviews.find((r) => r.id === replyMatch[1]);
      if (!rev) {
        sendJson(res, 404, { message: "Review not found." });
        return true;
      }
      if (teacher.role === "teacher" && rev.tutorName !== teacher.name) {
        sendJson(res, 403, { message: "You can only reply to your own reviews." });
        return true;
      }
      const text = String(body?.reply || "").trim().slice(0, 600);
      if (!text) {
        sendJson(res, 400, { message: "Reply text is required." });
        return true;
      }
      rev.tutorReply = text;
      rev.tutorReplyAt = new Date().toISOString();
      saveDb();
      sendJson(res, 200, { review: sanitizeReview(rev) });
      return true;
    }

    const helpfulMatch = sub.match(/^\/([^/]+)\/helpful$/);
    if (method === "POST" && helpfulMatch) {
      const account = getAuthAccount(req);
      const rev = db.tutorFeedback.reviews.find((r) => r.id === helpfulMatch[1]);
      if (!rev) {
        sendJson(res, 404, { message: "Review not found." });
        return true;
      }
      const set = new Set(rev.helpfulVoterIds || []);
      if (set.has(account.id)) set.delete(account.id);
      else set.add(account.id);
      rev.helpfulVoterIds = Array.from(set);
      saveDb();
      sendJson(res, 200, { helpfulCount: rev.helpfulVoterIds.length });
      return true;
    }

    const reportMatch = sub.match(/^\/([^/]+)\/report$/);
    if (method === "POST" && reportMatch) {
      const account = getAuthAccount(req);
      const rev = db.tutorFeedback.reviews.find((r) => r.id === reportMatch[1]);
      if (!rev) {
        sendJson(res, 404, { message: "Review not found." });
        return true;
      }
      rev.reports = [
        ...(rev.reports || []),
        {
          reporterId: account.id,
          reason: String(body?.reason || "Inappropriate review").slice(0, 240),
          createdAt: new Date().toISOString(),
        },
      ];
      rev.flaggedReason =
        rev.flaggedReason || `Reported: ${String(body?.reason || "Inappropriate")}`;
      saveDb();
      sendJson(res, 200, { ok: true });
      return true;
    }

    const editMatch = sub.match(/^\/([^/]+)$/);
    if (method === "PUT" && editMatch) {
      const student = getAuthAccount(req, "student");
      const rev = db.tutorFeedback.reviews.find((r) => r.id === editMatch[1]);
      if (!rev || rev.studentId !== student.id) {
        sendJson(res, 403, { message: "Cannot edit this feedback." });
        return true;
      }
      const ageHours = (Date.now() - new Date(rev.createdAt).getTime()) / 3600000;
      if (ageHours > (settings.editWindowHours ?? 48)) {
        sendJson(res, 400, {
          message: `Reviews can only be edited within ${settings.editWindowHours} hours.`,
        });
        return true;
      }
      if (body?.overallRating !== undefined)
        rev.overallRating = clampRating(body.overallRating, rev.overallRating);
      if (body?.categories) rev.categories = { ...rev.categories, ...body.categories };
      if (Array.isArray(body?.tags)) rev.tags = body.tags;
      if (body?.comment !== undefined)
        rev.comment = String(body.comment).trim().slice(0, 1000);
      if (body?.whatWentWrong !== undefined)
        rev.whatWentWrong = String(body.whatWentWrong).trim().slice(0, 600);
      if (body?.anonymous !== undefined) rev.anonymous = Boolean(body.anonymous);
      const flagged = detectAbuse(
        `${rev.comment} ${rev.whatWentWrong || ""}`,
        settings.bannedWords,
      );
      if (flagged) {
        rev.status = "Pending";
        rev.flaggedReason = flagged;
      }
      rev.updatedAt = new Date().toISOString();
      saveDb();
      sendJson(res, 200, { review: sanitizeReview(rev, student.id) });
      return true;
    }
  }

  return false;
}

import crypto from "node:crypto";

const BUNDLED_SOURCES = {
  algebra: {
    title: "Solving Linear Equations",
    subject: "Mathematics",
    segments: [
      {
        title: "Balance and Inverse Operations",
        transcript:
          "An equation stays balanced when you perform the same operation on both sides. To isolate the variable x, undo addition with subtraction and undo multiplication with division. For example, in 3x + 2 = 14, subtract 2 from both sides to get 3x = 12, then divide both sides by 3 to find x = 4. Always substitute your solution back into the original equation to verify that both sides are equal.",
      },
      {
        title: "Two-Step Equations with Fractions",
        transcript:
          "When an equation contains a fraction, clear the denominator by multiplying every term on both sides by the common denominator. For example, in (x/2) + 5 = 9, first subtract 5 to get x/2 = 4, then multiply both sides by 2 to get x = 8. Keeping steps orderly prevents sign errors and makes checking quick.",
      },
      {
        title: "Word Problems as Linear Equations",
        transcript:
          "Translate word problems by choosing a variable for the unknown quantity, identifying the fixed starting amount, and multiplying the rate of change by the variable. Set the expression equal to the given total, solve using inverse operations, and confirm your answer makes sense with units.",
      },
    ],
  },
  photosynthesis: {
    title: "Photosynthesis Essentials",
    subject: "Science",
    segments: [
      {
        title: "Reactants, Products, and Light Energy",
        transcript:
          "Photosynthesis is the process by which green plants convert light energy into chemical energy stored in glucose. The reactants are carbon dioxide from the air and water absorbed through roots. Chlorophyll inside chloroplasts captures sunlight. The products are glucose and oxygen gas released through stomata.",
      },
      {
        title: "Inside the Chloroplast",
        transcript:
          "Inside the chloroplast, light-dependent reactions occur in thylakoid membranes where water is split and oxygen is released alongside energy carriers ATP and NADPH. Next, the Calvin cycle in the stroma uses ATP and NADPH to fix carbon dioxide into glucose molecules.",
      },
      {
        title: "Limiting Factors of Photosynthesis",
        transcript:
          "The rate of photosynthesis depends on light intensity, carbon dioxide concentration, and temperature. If any single factor is in short supply, it acts as a limiting factor and slows glucose production even when other factors are abundant.",
      },
    ],
  },
  paragraphs: {
    title: "Writing Persuasive Paragraphs",
    subject: "English",
    segments: [
      {
        title: "Claim and Supporting Evidence",
        transcript:
          "A strong persuasive paragraph begins with a clear, debatable claim that states your main point. Next, introduce specific supporting evidence such as a verified fact, statistic, or textual quotation rather than a vague opinion.",
      },
      {
        title: "Explaining Evidence and Reasoning",
        transcript:
          "Evidence never speaks for itself. Follow your evidence with commentary that explains exactly how the proof supports your claim. Use transition words like therefore, consequently, and moreover to connect ideas smoothly.",
      },
      {
        title: "Addressing Counterarguments",
        transcript:
          "Strong writers acknowledge a reasonable opposing viewpoint and respectfully explain why their main claim remains more convincing. Ending with a concluding sentence reinforces your argument and leaves a clear takeaway.",
      },
    ],
  },
};

const MINUTE = 60_000;

function localDateStr(date, timezone = "Asia/Dhaka") {
  try {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat("en-CA", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        timeZone: timezone,
      })
        .formatToParts(date)
        .map((p) => [p.type, p.value]),
    );
    return `${parts.year}-${parts.month}-${parts.day}`;
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

function mondayOf(dateStr) {
  const base = dateStr ? new Date(dateStr + "T12:00:00Z") : new Date();
  const day = (base.getUTCDay() + 6) % 7;
  base.setUTCDate(base.getUTCDate() - day);
  return base.toISOString().slice(0, 10);
}

function addDays(dateStr, count) {
  const d = new Date(dateStr + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + count);
  return d.toISOString().slice(0, 10);
}

function overlaps(startMs, minutes, other) {
  const otherStart = Date.parse(other.startsAt);
  return (
    startMs < otherStart + other.minutes * MINUTE &&
    otherStart < startMs + minutes * MINUTE
  );
}

function ensureState(db) {
  if (!db.academics) {
    db.academics = {
      plans: {},
      sessions: {},
      tasks: {},
      readReminders: {},
    };
  }
  if (!db.flashcards) {
    db.flashcards = [];
  }
}

function buildPlanSlots(week, preferences, variant = 0, occupied = []) {
  const subjects =
    Array.isArray(preferences?.subjects) && preferences.subjects.length
      ? [...new Set(preferences.subjects.map((s) => String(s).trim()).filter(Boolean))]
      : ["Mathematics", "Science", "English"];
  const difficult = new Set(
    Array.isArray(preferences?.difficult) ? preferences.difficult : [],
  );
  const days =
    Array.isArray(preferences?.days) && preferences.days.length
      ? [...new Set(preferences.days.map(Number).filter((d) => d >= 0 && d <= 6))].sort(
          (a, b) => a - b,
        )
      : [0, 1, 2, 3, 4];
  const minutes = Math.max(15, Math.min(240, Number(preferences?.minutes) || 60));
  const start = /^\d{2}:\d{2}$/.test(String(preferences?.start || ""))
    ? String(preferences.start)
    : "17:00";
  const timezone = String(preferences?.timezone || "Asia/Dhaka");
  const goal = String(preferences?.goal || "revision");
  const examDate = preferences?.examDate ? String(preferences.examDate) : null;
  const todayStr = localDateStr(new Date(), timezone);

  const weighted = subjects.map((subject, index) => ({
    subject,
    priority: difficult.has(subject) ? 2 : 1,
    score: 0,
    order: (index - (variant % subjects.length) + subjects.length) % subjects.length,
  }));
  const quota = weighted.reduce((t, item) => t + item.priority, 0);

  const activeDays = days.filter((offset) => {
    const d = addDays(week, offset);
    return d >= todayStr && (!examDate || d <= examDate);
  }).length;

  const slotCount = Math.max(
    1,
    Math.min(
      Math.floor(minutes / 15),
      Math.max(
        Math.ceil(minutes / 50),
        Math.ceil(subjects.length / Math.max(1, activeDays)),
      ),
    ),
  );
  const size = Math.floor(minutes / slotCount);
  const extra = minutes % slotCount;

  const goalTopics = {
    exam: "Exam practice",
    weak: "Work through difficult concepts",
    lessons: "Complete a lesson and practice",
    revision: "Review key concepts",
  };

  const slots = [];
  const covered = new Set();
  let nextSlot = 0;

  for (const dayIdx of days) {
    const date = addDays(week, dayIdx);
    if (date < todayStr) continue;
    if (examDate && date > examDate) continue;

    const windowStart = new Date(`${date}T${start}:00`).getTime();
    const windowEnd = windowStart + minutes * MINUTE;
    let cursor = windowStart;

    for (let i = 0; i < slotCount; i++) {
      const length = size + (i < extra ? 1 : 0);
      while (
        cursor + length * MINUTE <= windowEnd &&
        occupied.some((block) => overlaps(cursor, length, block))
      ) {
        cursor += 5 * MINUTE;
      }
      if (cursor + length * MINUTE > windowEnd) break;

      for (const item of weighted) item.score += item.priority;
      const candidates =
        covered.size < subjects.length
          ? weighted.filter((item) => !covered.has(item.subject))
          : weighted;
      const chosen = candidates.reduce((best, item) =>
        item.score > best.score ||
        (item.score === best.score && item.order < best.order)
          ? item
          : best,
      );
      chosen.score -= quota;
      covered.add(chosen.subject);

      const isRevision =
        goal === "exam" &&
        (nextSlot % 3 === 0 || (examDate && date >= addDays(examDate, -1)));
      const topic = isRevision
        ? "Revision and practice questions"
        : goalTopics[goal] || "Review key concepts";

      slots.push({
        subject: chosen.subject,
        topic,
        date,
        startsAt: new Date(cursor).toISOString(),
        minutes: length,
        timezone,
      });
      nextSlot++;
      cursor += length * MINUTE;
    }
  }

  if (slots.length && variant % 2 === 1) {
    slots[0].topic =
      goal === "exam"
        ? "Revision and a timed practice set"
        : goal === "weak"
          ? "Practice problems and review corrections"
          : goal === "lessons"
            ? "Watch a lesson and check understanding"
            : "Recall key ideas and review mistakes";
  }

  return slots;
}

function generateCardsFromText(sourceTitle, segmentTitle, text, count) {
  const clean = String(text || "")
    .replace(/\[\d+(?:\.\d+)?s\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const sentences = clean
    .split(/(?<=[.!?।])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.split(/\s+/).length >= 4);

  const pool = sentences.length
    ? sentences
    : [`${segmentTitle || sourceTitle} explains core definitions and worked steps students should review.`];

  const templates = [
    (s, label) => ({
      front: `What is the key idea explained in ${label}?`,
      back: s,
    }),
    (s) => {
      const def = /\b([A-Za-z][A-Za-z0-9 -]{2,32}?)\s+(?:is|are|means|refers to)\s+(.+)/i.exec(s);
      if (def) {
        return {
          front: `Define or explain: ${def[1].trim()}`,
          back: s,
        };
      }
      return {
        front: `How does this step work in practice? (${s.split(/\s+/).slice(0, 6).join(" ")}…)`,
        back: s,
      };
    },
    (s, label) => ({
      front: `Why is this rule important in ${label}?`,
      back: s,
    }),
    (s) => ({
      front: `Recall the key takeaway about: ${s.split(/\s+/).slice(0, 5).join(" ")}`,
      back: s,
    }),
  ];

  const cards = [];
  const label = segmentTitle || sourceTitle;
  for (let i = 0; i < count; i++) {
    const sentence = pool[i % pool.length];
    const made = templates[i % templates.length](sentence, label);
    const suffix = i >= pool.length ? ` (Review ${i + 1})` : "";
    cards.push({
      id: crypto.randomUUID(),
      front: (made.front + suffix).slice(0, 180),
      back: made.back.slice(0, 320),
      status: "unreviewed",
    });
  }
  return cards;
}

function summarizeCollection(col) {
  return {
    id: col.id,
    title: col.title,
    lessonId: col.lessonId,
    lessonTitle: col.lessonTitle,
    course: col.course,
    segment: col.segment,
    segmentTitle: col.segmentTitle,
    updatedAt: col.updatedAt,
    total: col.cards.length,
    known: col.cards.filter((c) => c.status === "known").length,
    review: col.cards.filter((c) => c.status === "review").length,
  };
}

function buildRemindersForTasks(tasks, readSet) {
  const now = new Date();
  const reminders = [];
  for (const task of tasks) {
    if (task.status === "complete") continue;
    const todayStr = localDateStr(now, task.timezone || "Asia/Dhaka");
    if (todayStr > task.dueDate) continue;
    const dueMs = Date.parse(task.dueAt);
    const diffDays = Math.ceil((dueMs - now.getTime()) / 86400_000);
    let stage = null;
    if (todayStr === task.dueDate || diffDays <= 0) stage = 0;
    else if (diffDays <= 1) stage = 1;
    else if (diffDays <= 3) stage = 3;
    if (stage === null) continue;
    const id = `rem:${task.id}:${stage}`;
    reminders.push({
      id,
      stage,
      readAt: readSet.has(id) ? now.toISOString() : null,
      dueAt: task.dueAt,
      timezone: task.timezone,
      title: task.title,
      subject: task.subject,
      taskId: task.id,
    });
  }
  return reminders;
}

export function handleAcademicsAndFlashcards({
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
  if (!pathname.startsWith("/api/academics") && !pathname.startsWith("/api/flashcards")) {
    return false;
  }
  ensureState(db);
  const account = getAuthAccount(req);

  // ================= STUDY PLANNER & CHECKLIST =================
  if (pathname.startsWith("/api/academics")) {
    const sub = pathname.slice("/api/academics".length);

    if (method === "GET" && sub === "/plan") {
      const plan = db.academics.plans[account.id] || null;
      const timezone =
        plan?.preferences?.timezone ||
        urlObj.searchParams.get("timezone") ||
        "Asia/Dhaka";
      const today = localDateStr(new Date(), timezone);
      const currentWeek = mondayOf(today);
      const week = mondayOf(urlObj.searchParams.get("week") || currentWeek);
      const allSessions = db.academics.sessions[account.id] || [];
      const weekEnd = addDays(week, 6);
      const sessions = allSessions
        .filter((s) => s.date >= week && s.date <= weekEnd)
        .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
      sendJson(res, 200, {
        plan,
        sessions,
        week,
        today,
        currentWeek,
        timezone,
      });
      return true;
    }

    if (method === "POST" && sub === "/plan/preview") {
      const preferences = body.preferences || {};
      const timezone = String(preferences.timezone || "Asia/Dhaka");
      const week = mondayOf(body.week || localDateStr(new Date(), timezone));
      const variant = Number(body.variant) || 0;
      const existing = db.academics.plans[account.id] || null;
      const all = db.academics.sessions[account.id] || [];
      const weekEnd = addDays(week, 6);
      // Keep completed/ongoing sessions as occupied blocks so we never overlap them.
      const occupied = all.filter(
        (s) =>
          s.date >= week &&
          s.date <= weekEnd &&
          s.status !== "scheduled" &&
          s.status !== "skipped",
      );
      const sessions = buildPlanSlots(week, preferences, variant, occupied);
      if (!sessions.length) {
        sendJson(res, 409, {
          message:
            "No study sessions fit in this week with those days/exam date. Try selecting upcoming days or next week.",
        });
        return true;
      }
      sendJson(res, 200, {
        week,
        preferences,
        sessions,
        at: new Date().toISOString(),
        planId: existing?.id || null,
        variant,
        version: existing?.version || 0,
      });
      return true;
    }

    if (method === "POST" && sub === "/plan") {
      const preferences = body.preferences || {};
      const timezone = String(preferences.timezone || "Asia/Dhaka");
      const week = mondayOf(body.week || localDateStr(new Date(), timezone));
      const variant = Number(body.variant) || 0;
      const prev = db.academics.plans[account.id];
      const plan = {
        id: prev?.id || crypto.randomUUID(),
        version: (prev?.version || 0) + 1,
        preferences,
      };
      const all = db.academics.sessions[account.id] || [];
      const weekEnd = addDays(week, 6);
      // Preserve completed, ongoing, and skipped session history; only replace future scheduled slots in this week.
      const preserved = all.filter(
        (s) => !(s.date >= week && s.date <= weekEnd && s.status === "scheduled"),
      );
      const occupied = preserved.filter(
        (s) => s.date >= week && s.date <= weekEnd && s.status !== "skipped",
      );
      const slots = buildPlanSlots(week, preferences, variant, occupied);
      const nextSessions = slots.map((slot) => ({
        id: crypto.randomUUID(),
        ...slot,
        status: "scheduled",
      }));
      db.academics.plans[account.id] = plan;
      db.academics.sessions[account.id] = [...preserved, ...nextSessions];
      saveDb();
      sendJson(res, 200, { ok: true, plan, sessions: nextSessions });
      return true;
    }

    if (method === "DELETE" && sub === "/plan") {
      delete db.academics.plans[account.id];
      // Preserve completed/skipped history while clearing active scheduled/ongoing sessions.
      db.academics.sessions[account.id] = (
        db.academics.sessions[account.id] || []
      ).filter((s) => s.status === "completed" || s.status === "skipped");
      saveDb();
      sendJson(res, 200, { ok: true });
      return true;
    }

    if (method === "PATCH" && /^\/sessions\/[^/]+$/.test(sub)) {
      const id = sub.split("/")[2];
      const list = db.academics.sessions[account.id] || [];
      const item = list.find((s) => s.id === id);
      if (!item) {
        sendJson(res, 404, { message: "Study session not found." });
        return true;
      }
      const action = String(body.action || "");
      if (action === "start") {
        item.status = "ongoing";
      } else if (action === "complete") {
        item.status = "completed";
        item.completedAt = new Date().toISOString();
      } else if (action === "skip") {
        item.status = "skipped";
      } else if (action === "reschedule") {
        const nextDate = String(body.date || item.date);
        const nextTime = String(body.time || "17:00");
        const startsMs = new Date(`${nextDate}T${nextTime}:00`).getTime();
        if (!Number.isFinite(startsMs)) {
          sendJson(res, 400, { message: "Choose a valid date and time." });
          return true;
        }
        const conflict = list.some(
          (other) =>
            other.id !== item.id &&
            other.status !== "skipped" &&
            overlaps(startsMs, item.minutes, other),
        );
        if (conflict) {
          sendJson(res, 409, {
            message: "This session overlaps another study session.",
          });
          return true;
        }
        item.date = nextDate;
        item.startsAt = new Date(startsMs).toISOString();
        item.status = "scheduled";
      } else if (body.status) {
        item.status = String(body.status);
      }
      if (db.academics.plans[account.id]) {
        db.academics.plans[account.id].version += 1;
      }
      saveDb();
      sendJson(res, 200, { ok: true, session: item });
      return true;
    }

    // Checklist & deadline reminders
    if (method === "GET" && sub === "/checklist") {
      const tasks = (db.academics.tasks[account.id] || [])
        .slice()
        .sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt));
      sendJson(res, 200, tasks);
      return true;
    }

    if (method === "POST" && sub === "/checklist") {
      const dueDate = String(body.dueDate || addDays(localDateStr(new Date()), 2));
      const dueTime = String(body.dueTime || "23:59");
      const task = {
        id: crypto.randomUUID(),
        title: String(body.title || "Study Task").trim().slice(0, 120),
        subject: String(body.subject || "General").trim().slice(0, 120),
        type: String(body.type || "assignment"),
        status: "not-started",
        dueDate,
        dueTime,
        timezone: String(body.timezone || "Asia/Dhaka"),
        dueAt: new Date(`${dueDate}T${dueTime}:00`).toISOString(),
        description: String(body.description || "").slice(0, 2000),
        createdAt: new Date().toISOString(),
      };
      db.academics.tasks[account.id] = [task, ...(db.academics.tasks[account.id] || [])];
      saveDb();
      sendJson(res, 200, task);
      return true;
    }

    if (method === "PATCH" && /^\/checklist\/[^/]+\/status$/.test(sub)) {
      const id = sub.split("/")[2];
      const list = db.academics.tasks[account.id] || [];
      const task = list.find((t) => t.id === id);
      if (!task) {
        sendJson(res, 404, { message: "Checklist task not found." });
        return true;
      }
      task.status = String(body.status || "complete");
      saveDb();
      sendJson(res, 200, task);
      return true;
    }

    if (method === "PATCH" && /^\/checklist\/[^/]+$/.test(sub)) {
      const id = sub.split("/")[2];
      const list = db.academics.tasks[account.id] || [];
      const task = list.find((t) => t.id === id);
      if (!task) {
        sendJson(res, 404, { message: "Checklist task not found." });
        return true;
      }
      if (body.title !== undefined) task.title = String(body.title).trim().slice(0, 120);
      if (body.subject !== undefined) task.subject = String(body.subject).trim().slice(0, 120);
      if (body.type !== undefined) task.type = String(body.type);
      if (body.status !== undefined) task.status = String(body.status);
      if (body.description !== undefined) task.description = String(body.description).slice(0, 2000);
      if (body.dueDate !== undefined) task.dueDate = String(body.dueDate);
      if (body.dueTime !== undefined) task.dueTime = String(body.dueTime);
      if (body.timezone !== undefined) task.timezone = String(body.timezone);
      task.dueAt = new Date(`${task.dueDate}T${task.dueTime}:00`).toISOString();
      saveDb();
      sendJson(res, 200, task);
      return true;
    }

    if (method === "DELETE" && /^\/checklist\/[^/]+$/.test(sub)) {
      const id = sub.split("/")[2];
      db.academics.tasks[account.id] = (db.academics.tasks[account.id] || []).filter(
        (t) => t.id !== id,
      );
      saveDb();
      sendJson(res, 200, { ok: true });
      return true;
    }

    if (method === "GET" && sub === "/reminders") {
      const tasks = db.academics.tasks[account.id] || [];
      const readSet = new Set(db.academics.readReminders[account.id] || []);
      const reminders = buildRemindersForTasks(tasks, readSet);
      sendJson(res, 200, {
        unread: reminders.filter((r) => !r.readAt).length,
        reminders,
      });
      return true;
    }

    if (method === "POST" && sub.startsWith("/reminders")) {
      const readSet = new Set(db.academics.readReminders[account.id] || []);
      if (body.id) {
        readSet.add(String(body.id));
      } else {
        const reminders = buildRemindersForTasks(
          db.academics.tasks[account.id] || [],
          readSet,
        );
        for (const r of reminders) readSet.add(r.id);
      }
      db.academics.readReminders[account.id] = [...readSet];
      saveDb();
      sendJson(res, 200, { ok: true });
      return true;
    }
  }

  // ================= FLASHCARDS =================
  if (pathname.startsWith("/api/flashcards")) {
    const sub = pathname.slice("/api/flashcards".length);

    if (method === "GET" && (sub === "" || sub === "/")) {
      const mine = db.flashcards
        .filter((c) => c.ownerId === account.id && c.saved)
        .map(summarizeCollection);
      sendJson(res, 200, mine);
      return true;
    }

    if (method === "POST" && sub === "/generate") {
      const lessonId = String(body.lessonId || "").trim();
      const segIndex =
        body.segment === null || body.segment === undefined || body.segment === ""
          ? null
          : Number(body.segment);
      const count = Math.max(2, Math.min(20, Number(body.count) || 6));

      let lesson = BUNDLED_SOURCES[lessonId] || null;
      if (!lesson) {
        const course = db.courses.find((c) => c.id === lessonId && !c.removed);
        if (course) {
          lesson = {
            title: course.data.title,
            subject: course.data.subject,
            segments: course.data.segments || [],
          };
        }
      }
      if (!lesson) {
        sendJson(res, 404, { message: "Selected lesson could not be found." });
        return true;
      }

      const chosenSegments =
        segIndex !== null && lesson.segments[segIndex]
          ? [lesson.segments[segIndex]]
          : lesson.segments;
      const segTitle =
        segIndex !== null && lesson.segments[segIndex]
          ? lesson.segments[segIndex].title
          : null;
      const combinedText = chosenSegments
        .map((s) => s.transcript || s.title)
        .filter(Boolean)
        .join(" ");

      const cards = generateCardsFromText(
        lesson.title,
        segTitle,
        combinedText,
        count,
      );
      const collection = {
        id: crypto.randomUUID(),
        ownerId: account.id,
        saved: false,
        title:
          String(body.title || "").trim().slice(0, 120) ||
          `${lesson.title}${segTitle ? ` · ${segTitle}` : ""} Flashcards`,
        lessonId,
        lessonTitle: lesson.title,
        course: lesson.subject,
        segment: segIndex,
        segmentTitle: segTitle,
        updatedAt: new Date().toISOString(),
        cards,
      };
      db.flashcards.unshift(collection);
      saveDb();
      const { ownerId: _o, saved: _s, ...visible } = collection;
      sendJson(res, 200, visible);
      return true;
    }

    if (method === "POST" && /^\/[^/]+\/save$/.test(sub)) {
      const id = decodeURIComponent(sub.split("/")[1]);
      const col = db.flashcards.find((c) => c.id === id && c.ownerId === account.id);
      if (!col) {
        sendJson(res, 404, { message: "Flashcard preview not found." });
        return true;
      }
      col.saved = true;
      col.updatedAt = new Date().toISOString();
      saveDb();
      const { ownerId: _o, saved: _s, ...visible } = col;
      sendJson(res, 200, visible);
      return true;
    }

    if (method === "PATCH" && /^\/[^/]+\/cards\/[^/]+$/.test(sub)) {
      const parts = sub.split("/");
      const colId = decodeURIComponent(parts[1]);
      const cardId = decodeURIComponent(parts[3]);
      const col = db.flashcards.find((c) => c.id === colId && c.ownerId === account.id);
      const card = col?.cards.find((c) => c.id === cardId);
      if (!col || !card) {
        sendJson(res, 404, { message: "Card not found." });
        return true;
      }
      card.status = body.status === "known" ? "known" : "review";
      col.updatedAt = new Date().toISOString();
      saveDb();
      sendJson(res, 200, { id: card.id, status: card.status });
      return true;
    }

    if (method === "GET" && /^\/[^/]+$/.test(sub)) {
      const id = decodeURIComponent(sub.slice(1));
      const col = db.flashcards.find((c) => c.id === id && c.ownerId === account.id);
      if (!col) {
        sendJson(res, 404, { message: "Flashcard collection not found." });
        return true;
      }
      const { ownerId: _o, saved: _s, ...visible } = col;
      sendJson(res, 200, visible);
      return true;
    }

    if (method === "PATCH" && /^\/[^/]+$/.test(sub)) {
      const id = decodeURIComponent(sub.slice(1));
      const col = db.flashcards.find((c) => c.id === id && c.ownerId === account.id);
      if (!col) {
        sendJson(res, 404, { message: "Flashcard collection not found." });
        return true;
      }
      if (body.title) col.title = String(body.title).trim().slice(0, 120);
      col.updatedAt = new Date().toISOString();
      saveDb();
      const { ownerId: _o, saved: _s, cards: _c, ...info } = col;
      sendJson(res, 200, info);
      return true;
    }

    if (method === "DELETE" && /^\/[^/]+$/.test(sub)) {
      const id = decodeURIComponent(sub.slice(1));
      db.flashcards = db.flashcards.filter(
        (c) => !(c.id === id && c.ownerId === account.id),
      );
      saveDb();
      sendJson(res, 200, { ok: true });
      return true;
    }
  }

  return false;
}

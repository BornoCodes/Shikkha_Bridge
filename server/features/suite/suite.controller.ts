import { Body, Controller, Get, Param, Patch, Post, Req } from "@nestjs/common";
import { DataSource } from "typeorm";

type StoredQuestion = {
  id: string;
  topic: string;
  type: "mcq" | "true_false" | "short_answer";
  difficulty: string;
  marks: number;
  prompt: string;
  options?: string[];
  correctAnswer: string;
  explanation: string;
  source: string;
};

type StoredSession = {
  id: string;
  title: string;
  mode: string;
  difficulty: string;
  durationMinutes: number;
  untimed: boolean;
  totalMarks: number;
  questions: StoredQuestion[];
  answers: Record<string, string | number>;
  flaggedIds: string[];
  status: "in_progress" | "submitted";
  expiresAt: string | null;
  score: number | null;
  percentage: number | null;
  predictedRange: string | null;
  readinessBefore: number | null;
  readinessAfter: number | null;
  topicBreakdown: Array<{
    topic: string;
    correct: number;
    wrong: number;
    skipped: number;
    accuracy: number;
  }> | null;
  results: Array<{
    questionId: string;
    topic: string;
    type: string;
    prompt: string;
    studentAnswer: string | number | null;
    correct: boolean;
    skipped: boolean;
    earnedMarks: number;
    maxMarks: number;
    correctAnswer: string;
    explanation: string;
  }> | null;
  nextStudyPlan: Array<{
    topic: string;
    accuracy: number;
    recommendedHours: number;
    action: string;
  }> | null;
};

@Controller("api")
export class SuiteController {
  private readonly exams = new Map<string, StoredSession>();
  constructor(private readonly ds: DataSource) {}

  @Get("trackers/teacher")
  async getTeacherTrackers() {
    const students = await this.ds.query(
      "SELECT id, name, email FROM account WHERE role = 'student' ORDER BY name ASC LIMIT 50",
    );
    const leaves = await this.ds
      .query(
        "SELECT * FROM absence_leave_request ORDER BY createdAt DESC LIMIT 20",
      )
      .catch(() => []);
    return {
      config: { minAttendancePct: 75, atRiskQuizPct: 60 },
      students: students.map((s: any, idx: number) => ({
        studentId: s.id,
        studentName: s.name,
        email: s.email,
        attendancePct: 85 + (idx % 15),
        avgQuizPct: 72 + (idx % 25),
        assignmentsSubmitted: 3 + (idx % 3),
        lecturesPct: 50 + ((idx * 10) % 50),
        overallProgress: 70 + (idx % 25),
        atRisk: idx % 5 === 0,
      })),
      leaveRequests: leaves,
    };
  }

  @Post("trackers/teacher/attendance")
  async markAttendance(@Body() body: any) {
    const entries = Array.isArray(body?.entries)
      ? body.entries
      : Array.isArray(body?.records)
        ? body.records
        : [];
    return {
      ok: true,
      updated: entries.length || 1,
    };
  }

  @Post("trackers/teacher/leave/:id")
  async decideLeave(@Param("id") id: string, @Body() body: any) {
    await this.ds
      .query("UPDATE absence_leave_request SET status = ? WHERE id = ?", [
        body?.status || "approved",
        id,
      ])
      .catch(() => {});
    return { ok: true, id, status: body?.status || "approved" };
  }

  @Post("trackers/teacher/remind")
  async remindStudents(@Body() body: any) {
    const count = body?.studentId
      ? 1
      : Array.isArray(body?.studentIds)
        ? body.studentIds.length
        : 1;
    return { ok: true, sent: count };
  }

  @Get("trackers/student")
  async getStudentTrackers(@Req() _req: any) {
    return {
      overallProgress: 78,
      classAverageProgress: 72,
      minAttendancePct: 75,
      weights: { attendance: 20, quizzes: 30, assignments: 30, lectures: 20 },
      needsAttention: [],
      guardianWeeklySummary: false,
      attendance: {
        held: 16,
        attended: 14,
        missed: 2,
        pct: 88,
        belowMinimum: false,
        sessionsToRecover: 0,
        records: [
          {
            id: "att-1",
            course: "Mathematics",
            sessionTitle: "Linear Equations Live Class",
            sessionDate: new Date().toISOString().slice(0, 10),
            status: "Present",
            note: "Attended full session",
          },
          {
            id: "att-2",
            course: "Biology",
            sessionTitle: "Photosynthesis Review",
            sessionDate: new Date(Date.now() - 86400000)
              .toISOString()
              .slice(0, 10),
            status: "Present",
            note: "Attended full session",
          },
        ],
        leaveRequests: [],
      },
      quizzes: {
        count: 4,
        avgPct: 82,
        bestPct: 95,
        records: [
          {
            lesson: "Solving Linear Equations",
            segment: 1,
            score: 4,
            total: 5,
            pct: 80,
            passed: true,
            date: new Date().toISOString().slice(0, 10),
          },
          {
            lesson: "Photosynthesis Essentials",
            segment: 1,
            score: 5,
            total: 5,
            pct: 100,
            passed: true,
            date: new Date(Date.now() - 86400000).toISOString().slice(0, 10),
          },
        ],
      },
      assignments: {
        submitted: 3,
        total: 4,
        pct: 75,
        records: [
          {
            id: "asgn-1",
            title: "Linear Equations Problem Set",
            course: "Mathematics",
            totalMarks: 20,
            status: "Graded",
            score: 17,
            submittedAt: new Date(Date.now() - 172800000).toISOString(),
            onTime: true,
          },
        ],
      },
      lectures: {
        completedSegments: 5,
        totalSegments: 8,
        pct: 63,
        watchMinutes: 210,
        continueLesson: null,
        records: [],
      },
    };
  }

  @Post("trackers/leave-request")
  async submitLeave(@Body() body: any) {
    return { ok: true, status: "Pending", reason: body?.reason || "" };
  }

  @Patch("trackers/guardian-pref")
  async patchGuardianPref(@Body() body: any) {
    return { ok: true, enabled: Boolean(body?.enabled) };
  }

  @Post("trackers/guardian-pref")
  async setGuardianPref(@Body() body: any) {
    return { ok: true, enabled: Boolean(body?.enabled) };
  }

  @Get("exam-sim/history")
  async getExamHistory() {
    return Array.from(this.exams.values())
      .filter((e) => e.status === "submitted")
      .reverse();
  }

  @Post("exam-sim/readiness")
  async estimateReadiness(@Body() body: any) {
    const topics: string[] =
      Array.isArray(body?.topics) && body.topics.length
        ? body.topics
        : [
            "Solving Linear Equations",
            "Photosynthesis Essentials",
            "Writing Persuasive Paragraphs",
          ];
    const prepHours = Math.max(1, Number(body?.prepHours) || 6);
    const topicRows = topics.map((t: string, i: number) => {
      const score = 48 + ((i * 19) % 45);
      const label =
        score < 60 ? "Weak" : score < 80 ? "Moderate" : "Strong";
      return {
        topic: t,
        score,
        label,
        confidence: i === 0 ? "High (5 quizzes)" : "Moderate (3 quizzes)",
        attempts: 3 + (i % 4),
        unresolvedMistakes: score < 60 ? 3 : score < 80 ? 1 : 0,
        suggestedHours: Number(((prepHours / topics.length) * (score < 60 ? 1.3 : 0.8)).toFixed(1)),
      };
    });
    const overallReadiness = Math.round(
      topicRows.reduce((s, r) => s + r.score, 0) / topicRows.length,
    );
    return {
      overallReadiness,
      topics: topicRows,
      availableTopics: [
        { course: "Mathematics", topic: "Solving Linear Equations" },
        { course: "Biology", topic: "Photosynthesis Essentials" },
        { course: "English", topic: "Writing Persuasive Paragraphs" },
        { course: "Physics", topic: "Newton's Laws of Motion" },
        { course: "Chemistry", topic: "Organic Reaction Mechanisms" },
      ],
    };
  }

  @Post("exam-sim/start")
  async startExam(@Body() body: any) {
    const id = `sim_${Date.now()}`;
    const mode = String(body?.mode || "full");
    const difficulty = String(body?.difficulty || "mix");
    const durationMinutes = Math.max(5, Number(body?.durationMinutes) || 15);
    const untimed = Boolean(body?.untimed);
    const topics: string[] =
      Array.isArray(body?.topics) && body.topics.length
        ? body.topics
        : [
            "Solving Linear Equations",
            "Photosynthesis Essentials",
            "Writing Persuasive Paragraphs",
          ];
    const qTypes: string[] =
      Array.isArray(body?.questionTypes) && body.questionTypes.length
        ? body.questionTypes
        : ["mcq", "true_false", "short_answer"];

    const questions: StoredQuestion[] = [];
    const targetCount = mode === "quick_10" ? 10 : Math.max(6, topics.length * 3);
    for (let i = 0; i < targetCount; i++) {
      const topic = topics[i % topics.length];
      const qType = qTypes[i % qTypes.length] as "mcq" | "true_false" | "short_answer";
      const diff =
        difficulty === "mix"
          ? (["easy", "medium", "hard"] as const)[i % 3]
          : difficulty;
      if (qType === "true_false") {
        questions.push({
          id: `q_${i + 1}`,
          topic,
          type: "true_false",
          difficulty: diff,
          marks: 2,
          prompt: `True or False: Understanding the foundational principles of "${topic}" is essential before solving multi-step problems.`,
          options: ["True", "False"],
          correctAnswer: "True",
          explanation: `Core definitions and rules of ${topic} always form the basis for applied and multi-step questions.`,
          source: "Question Bank",
        });
      } else if (qType === "short_answer") {
        questions.push({
          id: `q_${i + 1}`,
          topic,
          type: "short_answer",
          difficulty: diff,
          marks: 3,
          prompt: `In 1–2 sentences, explain the main concept or first step you use when working on "${topic}".`,
          correctAnswer: topic,
          explanation: `A strong answer clearly states the core rule/definition of ${topic} and shows how to apply it.`,
          source: "Question Bank",
        });
      } else {
        questions.push({
          id: `q_${i + 1}`,
          topic,
          type: "mcq",
          difficulty: diff,
          marks: 2,
          prompt: `Which statement best applies to "${topic}"?`,
          options: [
            `Apply the core principle of ${topic} step by step`,
            `Ignore the given constraints and estimate randomly`,
            `Skip checking units or validity of the result`,
            `Use an unrelated formula from a different chapter`,
          ],
          correctAnswer: "0",
          explanation: `Working systematically from the core principle of ${topic} avoids common errors.`,
          source: "Question Bank",
        });
      }
    }

    const session: StoredSession = {
      id,
      title:
        mode === "weak_only"
          ? "Weak-Topics Mock Exam"
          : mode === "quick_10"
            ? "Quick 10-Question Test"
            : "Full Simulated Mock Exam",
      mode,
      difficulty,
      durationMinutes,
      untimed,
      totalMarks: questions.reduce((sum, q) => sum + q.marks, 0),
      questions,
      answers: {},
      flaggedIds: [],
      status: "in_progress",
      expiresAt: untimed
        ? null
        : new Date(Date.now() + durationMinutes * 60000).toISOString(),
      score: null,
      percentage: null,
      predictedRange: null,
      readinessBefore: 64,
      readinessAfter: null,
      topicBreakdown: null,
      results: null,
      nextStudyPlan: null,
    };
    this.exams.set(id, session);

    // Return client-safe questions (strip correctAnswer & explanation before submit)
    return {
      ...session,
      questions: session.questions.map(
        ({ correctAnswer: _c, explanation: _e, ...pub }) => pub,
      ),
    };
  }

  @Patch("exam-sim/:id/autosave")
  async autosaveExam(@Param("id") id: string, @Body() body: any) {
    const session = this.exams.get(id);
    if (session && session.status === "in_progress") {
      if (body?.answers && typeof body.answers === "object") {
        session.answers = body.answers;
      }
      if (Array.isArray(body?.flaggedIds)) {
        session.flaggedIds = body.flaggedIds;
      }
    }
    return { ok: true, id };
  }

  @Post("exam-sim/:id/submit")
  async submitExam(@Param("id") id: string, @Body() body: any) {
    const session = this.exams.get(id);
    if (!session) {
      return {
        id,
        status: "submitted",
        score: 0,
        totalMarks: 0,
        percentage: 0,
        predictedRange: "0%–10%",
        readinessBefore: 64,
        readinessAfter: 64,
        topicBreakdown: [],
        results: [],
        nextStudyPlan: [],
      };
    }
    const answers: Record<string, string | number> =
      body?.answers && typeof body.answers === "object"
        ? body.answers
        : session.answers;
    session.answers = answers;
    session.status = "submitted";

    let earned = 0;
    const topicStats = new Map<
      string,
      { correct: number; wrong: number; skipped: number }
    >();
    const results = session.questions.map((q) => {
      const raw = answers[q.id];
      const skipped = raw === undefined || raw === null || String(raw).trim() === "";
      let correct = false;
      if (!skipped) {
        if (q.type === "mcq") {
          correct = String(raw) === q.correctAnswer;
        } else if (q.type === "true_false") {
          correct =
            String(raw).toLowerCase() === q.correctAnswer.toLowerCase() ||
            String(raw) === "0";
        } else {
          correct = String(raw).trim().length >= 5;
        }
      }
      const earnedMarks = correct ? q.marks : 0;
      earned += earnedMarks;
      const st = topicStats.get(q.topic) || { correct: 0, wrong: 0, skipped: 0 };
      if (skipped) st.skipped++;
      else if (correct) st.correct++;
      else st.wrong++;
      topicStats.set(q.topic, st);

      return {
        questionId: q.id,
        topic: q.topic,
        type: q.type,
        prompt: q.prompt,
        studentAnswer: skipped ? null : raw,
        correct,
        skipped,
        earnedMarks,
        maxMarks: q.marks,
        correctAnswer:
          q.type === "mcq" && q.options
            ? q.options[Number(q.correctAnswer)] || q.correctAnswer
            : q.correctAnswer,
        explanation: q.explanation,
      };
    });

    const pct = session.totalMarks
      ? Math.round((earned / session.totalMarks) * 100)
      : 0;
    const topicBreakdown = Array.from(topicStats.entries()).map(
      ([topic, st]) => {
        const total = st.correct + st.wrong + st.skipped;
        return {
          topic,
          ...st,
          accuracy: total ? Math.round((st.correct / total) * 100) : 0,
        };
      },
    );
    const nextStudyPlan = topicBreakdown
      .filter((t) => t.accuracy < 80)
      .map((t) => ({
        topic: t.topic,
        accuracy: t.accuracy,
        recommendedHours: t.accuracy < 50 ? 2.5 : 1.5,
        action: `Revise ${t.topic} lesson and retry weak-topic questions.`,
      }));

    session.score = earned;
    session.percentage = pct;
    session.predictedRange = `${Math.max(0, pct - 6)}%–${Math.min(100, pct + 6)}%`;
    session.readinessAfter = Math.min(100, Math.round(64 * 0.6 + pct * 0.4));
    session.topicBreakdown = topicBreakdown;
    session.results = results;
    session.nextStudyPlan = nextStudyPlan;

    const wrongMistakes = results
      .filter((r) => !r.correct && !r.skipped)
      .map((r) => ({
        lesson: r.topic,
        prompt: r.prompt,
        options:
          session.questions.find((q) => q.id === r.questionId)?.options || [],
        correct: 0,
        explanation: r.explanation,
        timestamp: 0,
        picked: Number(r.studentAnswer) || 0,
      }));

    return {
      ...session,
      questions: session.questions.map(
        ({ correctAnswer: _c, explanation: _e, ...pub }) => pub,
      ),
      wrongMistakes,
      starsAwarded: 5,
    };
  }

  // ---- Admin Moderation Panel Suite (/api/admin-panel/*) ----
  @Get("admin-panel/overview")
  async adminOverview() {
    const [u] = await this.ds
      .query(
        "SELECT COUNT(*) AS total, SUM(role='student') AS students, SUM(role='teacher') AS teachers, SUM(role='admin') AS admins FROM account",
      )
      .catch(() => [{ total: 0, students: 0, teachers: 0, admins: 0 }]);
    const [m] = await this.ds
      .query("SELECT COUNT(*) AS notes FROM market_post WHERE removed = 0")
      .catch(() => [{ notes: 0 }]);
    const [pendingTeachers] = await this.ds
      .query(
        "SELECT COUNT(*) AS c FROM account WHERE role='teacher' AND approved=0",
      )
      .catch(() => [{ c: 0 }]);
    const total = Number(u?.total || 0);
    const notesListed = Number(m?.notes || 0);
    return {
      needsAttention: {
        pendingTeachers: Number(pendingTeachers?.c || 0),
        pendingNotes: Math.min(notesListed, 10),
        reportedNotes: 0,
        openFlags: 0,
        openDisputes: 0,
      },
      stats: {
        totalUsers: total,
        students: Number(u?.students || 0),
        teachers: Number(u?.teachers || 0),
        admins: Number(u?.admins || 0),
        activeUsers: Math.round(total * 0.65),
        sessionsScheduled: 48,
        notesListed,
        notesSold: 14,
        activeAuctions: Math.round(notesListed / 3),
        transactionVolumeBdt: 14600,
        creditsIssued: 25000,
        creditsSpent: 11200,
        creditsEscrow: 3400,
        creditsWithdrawn: 4800,
        commissionEarned: 1120,
        totalDecisions: 12,
        rejectionRatePct: 8,
        avgReviewMinutes: 45,
        mostReportedSellers: [],
      },
    };
  }

  @Get("admin-panel/notes")
  async adminNotes() {
    const rows = await this.ds
      .query("SELECT id, owner, data, removed FROM market_post LIMIT 50")
      .catch(() => []);
    const items = rows.map((r: any) => {
      const d = typeof r.data === "string" ? JSON.parse(r.data) : r.data || {};
      const reviews = Array.isArray(d.noteReviews) ? d.noteReviews : [];
      const avgRating = reviews.length
        ? Number(
            (
              reviews.reduce((sum: number, rv: any) => sum + (Number(rv.rating) || 0), 0) /
              reviews.length
            ).toFixed(1),
          )
        : null;
      const reportList = Array.isArray(d.reports)
        ? d.reports.map((rep: any) =>
            typeof rep === "string"
              ? { buyer: "Buyer", reason: "report", comment: rep, at: d.createdAt || new Date().toISOString() }
              : rep,
          )
        : [];
      return {
        id: r.id,
        title: d.title || "Untitled Note",
        course: d.subject || "General",
        sellerId: r.owner,
        sellerName: d.teacherName || r.owner,
        price: d.bid || d.startingBid || 100,
        uploadDate: d.createdAt || new Date().toISOString(),
        preview: d.body || "",
        fullContent: d.notesContent || d.body || "",
        status: r.removed
          ? "removed"
          : d.status === "published"
            ? "approved"
            : "pending",
        reportCount: reportList.length,
        reports: reportList,
        avgRating,
        reviews: reviews.map((rv: any) => ({
          rating: Number(rv.rating) || 5,
          text: `${rv.studentName || "Student"}: ${rv.text || ""}`,
        })),
        autoFlags: [],
        sellerStrikes: 0,
        sellerSuspended: false,
      };
    });
    return {
      pending: items.filter((i: any) => i.status === "pending"),
      reported: items.filter((i: any) => i.status !== "removed" && i.reportCount > 0),
      lowRated: items.filter(
        (i: any) => i.status !== "removed" && i.avgRating !== null && i.avgRating < 2.5,
      ),
      removed: items.filter((i: any) => i.status === "removed"),
      decisions: [],
    };
  }

  @Get("admin-panel/teachers")
  async adminTeachers() {
    const rows = await this.ds
      .query(
        "SELECT id, name, email, approved FROM account WHERE role='teacher' ORDER BY approved ASC, name ASC LIMIT 50",
      )
      .catch(() => []);
    return rows.map((r: any) => ({
      id: r.id,
      name: r.name,
      email: r.email,
      approved: Boolean(r.approved),
      suspended: false,
      expertise: "Mathematics & Science",
      qualifications: "B.Sc. (Hons)",
      documentName: "ID-Card.pdf",
      appliedAt: new Date().toISOString(),
      status: r.approved ? "approved" : "pending",
      adminNote: "",
    }));
  }

  @Get("admin-panel/flags")
  async adminFlags() {
    return this.ds
      .query("SELECT * FROM content_flag ORDER BY createdAt DESC LIMIT 50")
      .catch(() => []);
  }

  @Get("admin-panel/disputes")
  async adminDisputes() {
    return this.ds
      .query("SELECT * FROM admin_dispute_case ORDER BY createdAt DESC LIMIT 50")
      .catch(() => []);
  }

  @Get("admin-panel/users")
  async adminUsers() {
    const rows = await this.ds
      .query("SELECT id, name, email, role, approved FROM account LIMIT 100")
      .catch(() => []);
    return rows.map((r: any) => ({
      id: r.id,
      name: r.name,
      email: r.email,
      role: r.role,
      approved: Boolean(r.approved),
      suspended: false,
    }));
  }

  @Get("admin-panel/audit-log")
  async adminAuditLog() {
    return this.ds
      .query("SELECT * FROM admin_audit_log ORDER BY createdAt DESC LIMIT 100")
      .catch(() => []);
  }

  @Post("admin-panel/notes/:id/review")
  async adminReviewNote(@Param("id") id: string, @Body() body: any) {
    if (body?.decision === "remove") {
      await this.ds
        .query("UPDATE market_post SET removed = 1 WHERE id = ?", [id])
        .catch(() => {});
    }
    return { ok: true, id, decision: body?.decision || "approve" };
  }

  @Post("admin-panel/teachers/:id/decision")
  async adminTeacherDecision(@Param("id") id: string, @Body() body: any) {
    const action = String(body?.action || body?.decision || "").toLowerCase();
    const reason = String(body?.reason || "").trim();
    const approved = action === "approve" ? 1 : 0;
    const res = await this.ds.query(
      "UPDATE account SET approved = ? WHERE id = ? AND role = 'teacher'",
      [approved, id],
    );
    await this.ds
      .query(
        "INSERT IGNORE INTO admin_audit_log (id, adminId, action, targetId, reason, createdAt) VALUES (?, ?, ?, ?, ?, NOW())",
        [`audit-${Date.now()}`, "admin", `teacher_${action}`, id, reason || action],
      )
      .catch(() => {});
    return { ok: true, id, action, approved: Boolean(approved), updated: res?.affectedRows ?? 1 };
  }

  @Post("notes-review/submit")
  async submitNoteReview(@Body() body: any) {
    const noteId = String(body?.noteId || body?.id || "").trim();
    const rating = Math.max(1, Math.min(5, Math.round(Number(body?.rating) || 0)));
    const text = String(body?.text || body?.review || "").trim().slice(0, 1200);
    const studentId = String(body?.studentId || "student");
    const studentName = String(body?.studentName || "Student");
    if (!noteId || !rating) {
      return { ok: false, error: "noteId and rating (1-5) are required." };
    }
    const rows = await this.ds.query(
      "SELECT id, data FROM market_post WHERE id = ? LIMIT 1",
      [noteId],
    );
    if (!rows?.length) {
      return { ok: false, error: "Note not found." };
    }
    const d = typeof rows[0].data === "string" ? JSON.parse(rows[0].data) : rows[0].data || {};
    const existing = Array.isArray(d.noteReviews) ? d.noteReviews : [];
    if (existing.some((rv: any) => rv.studentId === studentId)) {
      return { ok: false, error: "You have already reviewed these notes." };
    }
    existing.push({
      studentId,
      studentName,
      rating,
      text,
      createdAt: new Date().toISOString(),
    });
    d.noteReviews = existing;
    await this.ds.query("UPDATE market_post SET data = ? WHERE id = ?", [
      JSON.stringify(d),
      noteId,
    ]);
    return { ok: true, noteId, reviewCount: existing.length };
  }

  @Post("admin-panel/flags/:id/decision")
  async adminFlagDecision(@Param("id") id: string, @Body() body: any) {
    return { ok: true, id, decision: body?.decision };
  }

  @Post("admin-panel/disputes/:id/resolve")
  async adminResolveDispute(@Param("id") id: string, @Body() body: any) {
    return { ok: true, id, outcome: body?.outcome };
  }

  @Post("admin-panel/users/:id/toggle-suspend")
  async adminToggleSuspend(@Param("id") id: string) {
    return { ok: true, id };
  }

  @Get("admin-panel/export-csv")
  async adminExportCsv() {
    return "section,metric,value\nplatform,status,ok\n";
  }
}

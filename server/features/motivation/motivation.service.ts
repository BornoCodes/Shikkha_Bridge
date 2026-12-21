import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import crypto from "node:crypto";
import { DataSource } from "typeorm";
import { Account } from "../accounts/accounts.model";
import {
  ClassChallenge,
  DEFAULT_MOTIVATION_RULES,
  LEVEL_THRESHOLDS,
  MotivationConfig,
  type MotivationRules,
  type StarSource,
  StarTransaction,
  StudentMotivationProfile,
} from "./motivation.model";

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function daysBetween(a: string, b: string) {
  const da = new Date(`${a}T00:00:00Z`).getTime();
  const db = new Date(`${b}T00:00:00Z`).getTime();
  return Math.round((db - da) / 86400000);
}

function computeLevel(totalStars: number) {
  let current: (typeof LEVEL_THRESHOLDS)[number] = LEVEL_THRESHOLDS[0];
  let next: (typeof LEVEL_THRESHOLDS)[number] | null = LEVEL_THRESHOLDS[1];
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

@Injectable()
export class MotivationService {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  async getRules(): Promise<MotivationRules> {
    const repo = this.db.getRepository(MotivationConfig);
    const existing = await repo.findOneBy({ id: "global" });
    return { ...DEFAULT_MOTIVATION_RULES, ...(existing?.rules || {}) };
  }

  async updateRules(
    admin: Account,
    patch: Partial<MotivationRules>,
  ): Promise<MotivationRules> {
    if (admin.role !== "admin") throw new ForbiddenException("Admin only.");
    const current = await this.getRules();
    const next: MotivationRules = {
      ...current,
      ...Object.fromEntries(
        Object.entries(patch).filter(([, v]) => v !== undefined),
      ),
    };
    await this.db.getRepository(MotivationConfig).save({
      id: "global",
      rules: next,
      updatedAt: new Date(),
    });
    return next;
  }

  private async ensureProfile(studentId: string) {
    const repo = this.db.getRepository(StudentMotivationProfile);
    let profile = await repo.findOneBy({ studentId });
    if (!profile) {
      profile = repo.create({
        studentId,
        leaderboardOptIn: true,
        currentStreak: 0,
        longestStreak: 0,
        freezeDaysRemaining: 2,
        lastActiveDate: null,
        activeDates: [],
        lastCelebratedLevel: "Beginner",
      });
      await repo.save(profile);
    }
    return profile;
  }

  async recordDailyActivity(studentId: string) {
    const repo = this.db.getRepository(StudentMotivationProfile);
    const profile = await this.ensureProfile(studentId);
    const today = todayKey();
    if (profile.lastActiveDate === today) return profile;

    if (!profile.lastActiveDate) {
      profile.currentStreak = 1;
    } else {
      const gap = daysBetween(profile.lastActiveDate, today);
      if (gap === 1) {
        profile.currentStreak += 1;
      } else if (gap === 2 && profile.freezeDaysRemaining > 0) {
        profile.freezeDaysRemaining -= 1;
        profile.currentStreak += 1;
      } else if (gap > 1) {
        profile.currentStreak = 1;
      }
    }
    profile.longestStreak = Math.max(
      profile.longestStreak,
      profile.currentStreak,
    );
    profile.lastActiveDate = today;
    const dates = new Set(profile.activeDates || []);
    dates.add(today);
    profile.activeDates = Array.from(dates).sort().slice(-60);
    await repo.save(profile);

    const rules = await this.getRules();
    await this.awardOnce(
      studentId,
      rules.dailyStreak,
      "streak",
      `Daily learning streak (${profile.currentStreak} day${profile.currentStreak === 1 ? "" : "s"})`,
      `streak:day:${today}`,
      null,
      false,
    );
    if (profile.currentStreak === 7) {
      await this.awardOnce(
        studentId,
        rules.streak7Bonus,
        "streak",
        "7-day learning streak bonus!",
        `streak:milestone:7:${today}`,
        null,
        false,
      );
    } else if (profile.currentStreak === 14) {
      await this.awardOnce(
        studentId,
        rules.streak14Bonus,
        "streak",
        "14-day learning streak bonus!",
        `streak:milestone:14:${today}`,
        null,
        false,
      );
    } else if (profile.currentStreak === 30) {
      await this.awardOnce(
        studentId,
        rules.streak30Bonus,
        "streak",
        "30-day learning streak bonus!",
        `streak:milestone:30:${today}`,
        null,
        false,
      );
    }
    return profile;
  }

  async awardOnce(
    studentId: string,
    amount: number,
    source: StarSource,
    reason: string,
    eventKey: string,
    awardedBy: string | null = null,
    repeatable = false,
  ): Promise<StarTransaction | null> {
    if (!studentId || amount <= 0) return null;
    const repo = this.db.getRepository(StarTransaction);
    const exists = await repo.findOneBy({ studentId, eventKey });
    if (exists) return null;

    if (repeatable) {
      const rules = await this.getRules();
      const startOfDay = new Date(`${todayKey()}T00:00:00Z`);
      const todayRows = await repo
        .createQueryBuilder("tx")
        .where("tx.studentId = :studentId", { studentId })
        .andWhere("tx.createdAt >= :startOfDay", { startOfDay })
        .getMany();
      const earnedToday = todayRows.reduce((s, r) => s + r.amount, 0);
      if (earnedToday >= rules.dailyRepeatableCap) return null;
    }

    const tx = repo.create({
      id: crypto.randomUUID(),
      studentId,
      amount,
      source,
      reason,
      eventKey,
      awardedBy,
      createdAt: new Date(),
    });
    await repo.save(tx);
    return tx;
  }

  async syncFromWorkspace(studentId: string, workspace: Record<string, any>) {
    const rules = await this.getRules();
    const awarded: StarTransaction[] = [];
    const attempts = Array.isArray(workspace?.attempts)
      ? workspace.attempts
      : [];
    const attendance = Array.isArray(workspace?.attendance)
      ? workspace.attendance
      : [];
    const submissions =
      workspace?.submissions && typeof workspace.submissions === "object"
        ? workspace.submissions
        : {};

    if (attempts.length || attendance.length || Object.keys(submissions).length) {
      await this.recordDailyActivity(studentId);
    }

    for (const a of attempts) {
      const segKey = `${a.lesson}:${a.segment}`;
      const total = Math.max(1, Number(a.total) || 4);
      const score = Number(a.score) || 0;
      const pct = Math.round((score / total) * 100);
      if (pct >= 50) {
        const tx = await this.awardOnce(
          studentId,
          rules.lectureSegment,
          "lecture",
          `Completed lecture segment (${segKey})`,
          `lecture:segment:${segKey}`,
        );
        if (tx) awarded.push(tx);
      }
      if (pct >= 90) {
        const tx = await this.awardOnce(
          studentId,
          rules.quiz90Bonus,
          "quiz",
          `90%+ quiz excellence bonus (${pct}%)`,
          `quiz:90:${segKey}`,
        );
        if (tx) awarded.push(tx);
      } else if (pct >= 70) {
        const tx = await this.awardOnce(
          studentId,
          rules.quiz70Bonus,
          "quiz",
          `70%+ quiz score bonus (${pct}%)`,
          `quiz:70:${segKey}`,
        );
        if (tx) awarded.push(tx);
      }
    }

    for (const day of attendance) {
      const tx = await this.awardOnce(
        studentId,
        rules.attendance,
        "attendance",
        `Full attendance recorded (${day})`,
        `attendance:${day}`,
      );
      if (tx) awarded.push(tx);
    }

    for (const [key, sub] of Object.entries<any>(submissions)) {
      const tx = await this.awardOnce(
        studentId,
        rules.assignment,
        "assignment",
        `Submitted assignment (${sub?.title || key})`,
        `assignment:ws:${key}`,
      );
      if (tx) awarded.push(tx);
    }

    return awarded;
  }

  async studentDashboard(student: Account) {
    const profile = await this.ensureProfile(student.id);
    const rules = await this.getRules();
    const txRepo = this.db.getRepository(StarTransaction);
    const allTx = await txRepo.find({
      where: { studentId: student.id },
      order: { createdAt: "DESC" },
    });
    const totalStars = allTx.reduce((s, t) => s + t.amount, 0);
    const levelInfo = computeLevel(totalStars);
    const justLeveledUp = profile.lastCelebratedLevel !== levelInfo.level;
    if (justLeveledUp) {
      profile.lastCelebratedLevel = levelInfo.level;
      await this.db.getRepository(StudentMotivationProfile).save(profile);
    }

    const breakdown: Record<string, number> = {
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

    const today = todayKey();
    const weeklyTrend: Array<{ label: string; stars: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
      const sum = allTx
        .filter((t) => new Date(t.createdAt).toISOString().slice(0, 10) === d)
        .reduce((s, t) => s + t.amount, 0);
      weeklyTrend.push({ label: d.slice(5), stars: sum });
    }

    const monthlyTrend: Array<{ label: string; stars: number }> = [];
    for (let w = 3; w >= 0; w--) {
      const end = Date.now() - w * 7 * 86400000;
      const start = end - 7 * 86400000;
      const sum = allTx
        .filter((t) => {
          const ms = new Date(t.createdAt).getTime();
          return ms >= start && ms < end;
        })
        .reduce((s, t) => s + t.amount, 0);
      monthlyTrend.push({ label: `Week ${4 - w}`, stars: sum });
    }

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

    const todayTx = allTx.filter(
      (t) => new Date(t.createdAt).toISOString().slice(0, 10) === today,
    );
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

    const leaderboard = await this.buildLeaderboard(student.id, rules);
    const challenges = await this.db
      .getRepository(ClassChallenge)
      .find({ order: { createdAt: "DESC" } });

    const message = levelInfo.nextLevel
      ? `You are ${levelInfo.starsToNext} stars away from ${levelInfo.nextLevel}!`
      : "You have reached Master level — keep inspiring the class!";

    return {
      totalStars,
      ...levelInfo,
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
      leaderboard,
      breakdown,
      weeklyTrend,
      monthlyTrend,
      todaysGoals,
      badges,
      challenges,
      history: allTx.slice(0, 80),
      rules,
    };
  }

  private async buildLeaderboard(studentId: string, rules: MotivationRules) {
    if (!rules.leaderboardEnabled) {
      return { weekly: [], allTime: [], myAllTimeRank: null, myWeeklyRank: null };
    }
    const students = await this.db
      .getRepository(Account)
      .find({ where: { role: "student" } });
    const profiles = await this.db
      .getRepository(StudentMotivationProfile)
      .find();
    const txs = await this.db.getRepository(StarTransaction).find();
    const weekAgo = Date.now() - 7 * 86400000;

    const rows = students
      .map((s) => {
        const p = profiles.find((pr) => pr.studentId === s.id);
        const optIn = p ? p.leaderboardOptIn : true;
        if (!optIn && s.id !== studentId) return null;
        const myTxs = txs.filter((t) => t.studentId === s.id);
        const allTime = myTxs.reduce((sum, t) => sum + t.amount, 0);
        const weekly = myTxs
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
      .filter((r): r is NonNullable<typeof r> => Boolean(r));

    const allTimeSorted = [...rows]
      .sort((a, b) => b.allTime - a.allTime)
      .map((r, i) => ({ ...r, rank: i + 1 }));
    const weeklySorted = [...rows]
      .sort((a, b) => b.weekly - a.weekly)
      .map((r, i) => ({ ...r, rank: i + 1 }));

    const myAll = allTimeSorted.find((r) => r.studentId === studentId) || null;
    const myWk = weeklySorted.find((r) => r.studentId === studentId) || null;
    const topAll = allTimeSorted.slice(0, 10);
    if (myAll && !topAll.some((r) => r.studentId === studentId)) topAll.push(myAll);
    const topWk = weeklySorted.slice(0, 10);
    if (myWk && !topWk.some((r) => r.studentId === studentId)) topWk.push(myWk);

    return {
      allTime: topAll,
      weekly: topWk,
      myAllTimeRank: myAll?.rank ?? null,
      myWeeklyRank: myWk?.rank ?? null,
    };
  }

  async setPrivacy(student: Account, optIn: boolean) {
    const profile = await this.ensureProfile(student.id);
    profile.leaderboardOptIn = Boolean(optIn);
    await this.db.getRepository(StudentMotivationProfile).save(profile);
    return { leaderboardOptIn: profile.leaderboardOptIn };
  }

  async teacherOverview(teacher: Account) {
    if (teacher.role !== "teacher" && teacher.role !== "admin") {
      throw new ForbiddenException("Teacher access required.");
    }
    const students = await this.db
      .getRepository(Account)
      .find({ where: { role: "student" } });
    const profiles = await this.db
      .getRepository(StudentMotivationProfile)
      .find();
    const txs = await this.db.getRepository(StarTransaction).find();
    const weekAgo = Date.now() - 7 * 86400000;
    const twoWeeksAgo = Date.now() - 14 * 86400000;

    const studentRows = students.map((s) => {
      const p = profiles.find((pr) => pr.studentId === s.id);
      const mine = txs.filter((t) => t.studentId === s.id);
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
        streak: p?.currentStreak ?? 0,
      };
    });

    const classTotalStars = studentRows.reduce((s, r) => s + r.totalStars, 0);
    const avgWeeklyStars = studentRows.length
      ? Math.round(
          (studentRows.reduce((s, r) => s + r.thisWeekStars, 0) /
            studentRows.length) *
            10,
        ) / 10
      : 0;
    const mostImproved = [...studentRows]
      .sort((a, b) => b.deltaStars - a.deltaStars)
      .slice(0, 5);
    const fallingActivity = studentRows.filter(
      (r) => r.deltaStars < 0 || r.thisWeekStars === 0,
    );
    const challenges = await this.db
      .getRepository(ClassChallenge)
      .find({ order: { createdAt: "DESC" } });
    const rules = await this.getRules();

    return {
      classTotalStars,
      avgWeeklyStars,
      studentCount: studentRows.length,
      teacherDailyBonusCap: rules.teacherDailyBonusCap,
      students: studentRows.sort((a, b) => b.totalStars - a.totalStars),
      mostImproved,
      fallingActivity,
      challenges,
    };
  }

  async awardTeacherBonus(
    teacher: Account,
    studentId: string,
    amount: number,
    reason: string,
  ) {
    if (teacher.role !== "teacher" && teacher.role !== "admin") {
      throw new ForbiddenException("Teacher access required.");
    }
    const cleanAmount = Math.floor(Number(amount));
    const cleanReason = String(reason || "").trim();
    if (!studentId || cleanAmount < 1 || cleanAmount > 20 || !cleanReason) {
      throw new BadRequestException(
        "Provide student, bonus stars (1–20), and a short reason.",
      );
    }
    const rules = await this.getRules();
    const startOfDay = new Date(`${todayKey()}T00:00:00Z`);
    const todayGiven = await this.db
      .getRepository(StarTransaction)
      .createQueryBuilder("tx")
      .where("tx.awardedBy = :tid", { tid: teacher.id })
      .andWhere("tx.createdAt >= :startOfDay", { startOfDay })
      .getMany();
    const givenSum = todayGiven.reduce((s, t) => s + t.amount, 0);
    if (givenSum + cleanAmount > rules.teacherDailyBonusCap) {
      throw new BadRequestException(
        `Daily bonus limit (${rules.teacherDailyBonusCap} stars) exceeded.`,
      );
    }
    const tx = await this.awardOnce(
      studentId,
      cleanAmount,
      "teacher_bonus",
      `Teacher bonus (${teacher.name}): ${cleanReason}`,
      `bonus:${teacher.id}:${studentId}:${Date.now()}`,
      teacher.id,
      false,
    );
    return { transaction: tx };
  }

  async createChallenge(
    teacher: Account,
    body: { title?: string; description?: string; rewardStars?: number; dueDate?: string },
  ) {
    if (teacher.role !== "teacher" && teacher.role !== "admin") {
      throw new ForbiddenException("Teacher access required.");
    }
    const title = String(body.title || "").trim();
    if (!title) throw new BadRequestException("Challenge title is required.");
    const repo = this.db.getRepository(ClassChallenge);
    const challenge = repo.create({
      id: crypto.randomUUID(),
      teacherId: teacher.id,
      teacherName: teacher.name,
      title,
      description: String(body.description || "").trim(),
      rewardStars: Math.min(50, Math.max(5, Number(body.rewardStars) || 15)),
      dueDate: String(body.dueDate || todayKey()),
      completedStudentIds: [],
      createdAt: new Date(),
    });
    await repo.save(challenge);
    return challenge;
  }

  async completeChallengeForStudent(
    teacher: Account,
    challengeId: string,
    studentId: string,
  ) {
    if (teacher.role !== "teacher" && teacher.role !== "admin") {
      throw new ForbiddenException("Teacher access required.");
    }
    const repo = this.db.getRepository(ClassChallenge);
    const challenge = await repo.findOneBy({ id: challengeId });
    if (!challenge) throw new BadRequestException("Challenge not found.");
    if (!challenge.completedStudentIds.includes(studentId)) {
      challenge.completedStudentIds = [
        ...challenge.completedStudentIds,
        studentId,
      ];
      await repo.save(challenge);
      await this.awardOnce(
        studentId,
        challenge.rewardStars,
        "challenge",
        `Completed class challenge: ${challenge.title}`,
        `challenge:${challenge.id}`,
        teacher.id,
        false,
      );
    }
    return challenge;
  }
}


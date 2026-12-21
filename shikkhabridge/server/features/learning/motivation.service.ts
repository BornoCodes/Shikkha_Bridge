import { BadRequestException, Injectable } from "@nestjs/common";
import { Account } from "../accounts/accounts.model";
import { str } from "../../shared/fields";
import {
  challengeKinds,
  CourseEnrollment,
  Input,
  LearningChallenge,
  LearningFreeze,
  LearningNotice,
  LearningPrivacy,
  LearningRules,
  LearningStar,
} from "./learning.model";
import {
  choice,
  dateTime,
  day,
  defaults,
  integer,
  LearningStore,
} from "./learning.store";
import { In, Like, MoreThanOrEqual } from "typeorm";

const names = ["Beginner", "Learner", "Achiever", "Scholar", "Master"];
const group: Record<string, string> = {
  lecture: "Lectures",
  quizHigh: "Quizzes and grades",
  quizMid: "Quizzes and grades",
  first: "Quizzes and grades",
  assignment: "Assignments",
  attendance: "Attendance",
  mistake: "Mistake revision",
  mock: "Mock exams",
  improved: "Mock exams",
  daily: "Streaks",
  streak: "Streaks",
  review: "Feedback",
  bonus: "Teacher bonus",
};
@Injectable()
export class MotivationService {
  constructor(private readonly store: LearningStore) {}

  async report(student: string) {
    const manager = this.store.db.manager;
    const [history, privacy, rules, freezes, members] = await Promise.all([
      manager.find(LearningStar, {
        where: { student },
        order: { createdAt: "DESC" },
      }),
      manager.findOneBy(LearningPrivacy, { student }),
      this.store.rules(),
      manager.findBy(LearningFreeze, { student }),
      manager.findBy(CourseEnrollment, { student }),
    ]);
    const total = history.reduce((a, b) => a + b.amount, 0);
    const level = Math.max(
      0,
      rules.levels.filter((value) => total >= value).length - 1,
    );
    const days = new Set([
      ...history
        .filter((row) => row.kind === "daily")
        .map((row) => row.source.slice(6)),
      ...freezes.map((row) => row.date),
    ]);
    const date = (offset: number) =>
      new Date(Date.now() + offset * day).toISOString().slice(0, 10);
    let streak = 0,
      cursor = days.has(date(0)) ? 0 : -1;
    while (days.has(date(cursor--))) streak++;
    const breakdown: Record<string, number> = {};
    const perDay: Record<string, number> = {};
    for (const item of history) {
      const bucket = group[item.kind] ?? item.kind;
      breakdown[bucket] = (breakdown[bucket] ?? 0) + item.amount;
      const at = item.createdAt.toISOString().slice(0, 10);
      perDay[at] = (perDay[at] ?? 0) + item.amount;
    }
    const count = (kind: string) =>
      history.filter((item) => item.kind === kind).length;
    const thresholds = { ...defaults.badges, ...rules.badges };
    const maxStreak = Math.max(
      streak,
      ...history
        .filter((item) => item.kind === "streak")
        .map((item) => Number(item.source.split(":")[1])),
    );
    const badges = [
      {
        name:
          thresholds.quiz === 1
            ? "First Quiz Passed"
            : thresholds.quiz + " Quizzes Passed",
        earned: count("lecture") >= thresholds.quiz,
      },
      {
        name: thresholds.mistake + " Mistakes Mastered",
        earned: count("mistake") >= thresholds.mistake,
      },
      {
        name: thresholds.streak + "-Day Streak",
        earned: maxStreak >= thresholds.streak,
      },
      {
        name: thresholds.attendance + " Sessions Attended",
        earned: count("attendance") >= thresholds.attendance,
      },
    ];
    const challengeRows = await manager.findBy(LearningChallenge, {
      course: In(members.map((member) => member.course)),
      ends: MoreThanOrEqual(new Date()),
    });
    const challenges = await Promise.all(
      challengeRows.map(async (item) => ({
        ...item,
        progress: await this.store.challengeProgress(manager, item, student),
      })),
    );
    const freezesRemaining = Math.max(
      0,
      2 -
        freezes.filter((item) => item.date.slice(0, 7) === date(-1).slice(0, 7))
          .length,
    );
    const freezeAvailable =
      freezesRemaining > 0 &&
      !days.has(date(-1)) &&
      days.has(date(-2)) &&
      days.has(date(0));
    return {
      challenges,
      freezeAvailable,
      freezesRemaining,
      total,
      level: names[level],
      levelStart: rules.levels[level],
      next: rules.levels[level + 1] ?? null,
      nextName: names[level + 1] ?? null,
      streak,
      breakdown,
      history: history
        .slice(0, 100)
        .map(({ id, amount, reason, kind, createdAt }) => ({
          id,
          amount,
          reason,
          kind,
          createdAt,
        })),
      badges,
      trend: Array.from({ length: 30 }, (_, i) => ({
        date: date(i - 29),
        amount: perDay[date(i - 29)] ?? 0,
      })),
      goals: [
        {
          title: "Pass a lesson segment",
          kind: "lecture",
          stars: rules.stars.lecture,
        },
        {
          title: "Master a missed question",
          kind: "mistake",
          stars: rules.stars.mistake,
        },
        {
          title: "Submit an assignment on time",
          kind: "assignment",
          stars: rules.stars.assignment,
        },
      ].map((goal) => ({
        ...goal,
        done: history.some(
          (row) =>
            row.kind === goal.kind &&
            row.createdAt.toISOString().slice(0, 10) === date(0),
        ),
      })),
      optIn: privacy?.leaderboard ?? false,
      leaderboard: rules.leaderboard,
    };
  }

  async leaderboard(student: string, course: string, weekly: boolean) {
    if (!(await this.store.rules()).leaderboard)
      return { rows: [], position: null };
    const manager = this.store.db.manager;
    if (course) await this.store.enrolled(course, student);
    if (
      !(await manager.existsBy(LearningPrivacy, { student, leaderboard: true }))
    )
      return { rows: [], position: null };
    const query = manager
      .getRepository(LearningPrivacy)
      .createQueryBuilder("privacy")
      .innerJoin(Account, "account", "account.id=privacy.student")
      .innerJoin(LearningStar, "star", "star.student=account.id")
      .select("account.id", "id")
      .addSelect("account.name", "name")
      .addSelect("SUM(star.amount)", "amount")
      .where("privacy.leaderboard = 1");
    if (course)
      query.innerJoin(
        CourseEnrollment,
        "member",
        "member.student=account.id AND member.course=:course",
        { course },
      );
    if (weekly) {
      const start = new Date();
      start.setUTCHours(0, 0, 0, 0);
      start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
      query.andWhere("star.createdAt >= :start", { start });
    }
    const result = await query
      .groupBy("account.id,account.name")
      .orderBy("amount", "DESC")
      .addOrderBy("account.id", "ASC")
      .getRawMany();
    return {
      rows: result.slice(0, 10).map((row, index) => ({
        rank: index + 1,
        name: row.name,
        amount: Number(row.amount),
        mine: row.id === student,
      })),
      position: result.findIndex((row) => row.id === student) + 1 || null,
    };
  }

  async opt(student: string, input: Input) {
    if (typeof input.enabled !== "boolean")
      throw new BadRequestException("Choose an opt-in setting.");
    await this.store.db.manager.save(LearningPrivacy, {
      student,
      leaderboard: input.enabled,
    });
    return { ok: true };
  }

  async bonus(teacher: string, course: string, input: Input) {
    await this.store.owned(course, teacher);
    const student = str(input.student, 36),
      reason = str(input.reason, 100);
    await this.store.enrolled(course, student);
    return this.store.db.transaction("READ COMMITTED", async (manager) => {
      await this.store.lock(manager, student);
      const rules = await this.store.rules(manager);
      const amount = integer(
        input.amount,
        1,
        Math.max(1, rules.stars.bonus),
        "Bonus stars",
      );
      await this.store.award(
        manager,
        student,
        "bonus:" + teacher + ":" + new Date().toISOString().slice(0, 10),
        "bonus",
        reason,
        amount,
      );
      return { ok: true };
    });
  }

  async classStars(teacher: string, course: string) {
    await this.store.owned(course, teacher);
    const db = this.store.db.manager;
    const ids = (await db.findBy(CourseEnrollment, { course })).map(
      (item) => item.student,
    );
    const [names, entries] = await Promise.all([
      db.find(Account, { select: ["id", "name"], where: { id: In(ids) } }),
      db.findBy(LearningStar, { student: In(ids) }),
    ]);
    const now = Date.now();
    return names
      .map((account) => {
        const own = entries.filter((row) => row.student === account.id);
        const weekly = own
          .filter((row) => row.createdAt.getTime() > now - 7 * day)
          .reduce((sum, row) => sum + row.amount, 0);
        const prior = own
          .filter(
            (row) =>
              row.createdAt.getTime() <= now - 7 * day &&
              row.createdAt.getTime() > now - 14 * day,
          )
          .reduce((sum, row) => sum + row.amount, 0);
        return {
          ...account,
          weekly,
          change: weekly - prior,
          total: own.reduce((sum, row) => sum + row.amount, 0),
        };
      })
      .sort((a, b) => b.change - a.change);
  }

  async freeze(student: string) {
    return this.store.db.transaction("READ COMMITTED", async (manager) => {
      await this.store.lock(manager, student);
      const date = (offset: number) =>
        new Date(Date.now() + offset * day).toISOString().slice(0, 10);
      const yesterday = date(-1);
      const existing = await manager.countBy(LearningFreeze, {
        student,
        date: Like(yesterday.slice(0, 7) + "-%"),
      });
      const active = await manager.findBy(LearningStar, {
        student,
        source: In([0, -1, -2].map((offset) => "daily:" + date(offset))),
      });
      if (
        existing >= 2 ||
        active.length !== 2 ||
        active.some((item) => item.source === "daily:" + yesterday)
      )
        throw new BadRequestException(
          "A freeze covers yesterday only when you studied the day before and again today.",
        );
      await manager
        .getRepository(LearningFreeze)
        .createQueryBuilder()
        .insert()
        .values({ student, date: yesterday })
        .orIgnore()
        .execute();
      return { ok: true };
    });
  }

  async challenge(teacher: string, course: string, input: Input) {
    await this.store.owned(course, teacher);
    const ends = dateTime(input.ends);
    if (ends <= new Date())
      throw new BadRequestException("Choose a future challenge deadline.");
    const title = str(input.title, 120),
      kind = choice(input.kind, challengeKinds, "challenge activity"),
      target = integer(input.target, 1, 20, "Target"),
      reward = integer(input.reward, 1, 30, "Star reward");
    return this.store.db.manager.save(LearningChallenge, {
      course,
      title,
      kind,
      target,
      reward,
      ends,
    });
  }

  async challengeList(teacher: string, course: string) {
    await this.store.owned(course, teacher);
    const db = this.store.db.manager;
    const [challenges, members] = await Promise.all([
      db.find(LearningChallenge, {
        where: { course },
        order: { createdAt: "DESC" },
        take: 40,
      }),
      db.findBy(CourseEnrollment, { course }),
    ]);
    const students = await db.find(Account, {
      select: ["id", "name"],
      where: { id: In(members.map((item) => item.student)) },
    });
    return Promise.all(
      challenges.map(async (item) => ({
        ...item,
        participants: await Promise.all(
          students.map(async (student) => ({
            ...student,
            progress: await this.store.challengeProgress(db, item, student.id),
          })),
        ),
      })),
    );
  }

  async notices(student: string) {
    const manager = this.store.db.manager;
    const date = (offset: number) =>
      new Date(Date.now() + offset * day).toISOString().slice(0, 10);
    const recent = await manager.findBy(LearningStar, {
      student,
      source: In([-3, -2, -1, 0].map((offset) => "daily:" + date(offset))),
    });
    const activity = new Set(recent.map((item) => item.source));
    if (
      activity.has("daily:" + date(-3)) &&
      activity.has("daily:" + date(-2)) &&
      !activity.has("daily:" + date(-1)) &&
      !(await manager.existsBy(LearningFreeze, { student, date: date(-1) }))
    )
      await this.store.notice(
        manager,
        student,
        "streak-gap:" + date(-1),
        "Your learning streak paused. Visit My Stars to review your progress.",
        "stars",
      );
    const [items, unread] = await Promise.all([
      manager.find(LearningNotice, {
        where: { student },
        order: { createdAt: "DESC" },
        take: 40,
      }),
      manager.countBy(LearningNotice, { student, read: false }),
    ]);
    return {
      items: items.map(({ id, message, route, read, createdAt }) => ({
        id,
        message,
        route,
        read,
        createdAt,
      })),
      unread,
    };
  }

  async read(student: string, id?: string) {
    await this.store.db.manager.update(
      LearningNotice,
      { student, ...(id ? { id } : {}) },
      { read: true },
    );
    return { ok: true };
  }

  async configure(input: Input) {
    const current = await this.store.rules();
    const next = { ...current, stars: { ...current.stars } };
    for (const [key, value] of Object.entries(input.stars ?? {}))
      if (Object.hasOwn(defaults.stars, key))
        next.stars[key] = integer(value, 0, 100, key);
    if (input.badges && typeof input.badges === "object") {
      const thresholds = { ...defaults.badges, ...current.badges };
      for (const [key, value] of Object.entries(input.badges))
        if (Object.hasOwn(thresholds, key))
          thresholds[key] = integer(value, 1, 365, "Badge threshold");
      next.badges = thresholds;
    }
    if (Array.isArray(input.levels)) {
      if (input.levels.length !== 5)
        throw new BadRequestException("Provide five level thresholds.");
      const values = input.levels.map((value) =>
        integer(value, 0, 1000000, "Level threshold"),
      );
      if (
        values[0] !== 0 ||
        values.some((value, index) => index > 0 && value <= values[index - 1])
      )
        throw new BadRequestException(
          "Level thresholds must increase from zero.",
        );
      next.levels = values;
    }
    if (Array.isArray(input.words))
      next.words = [
        ...new Set(input.words.slice(0, 100).map((value) => str(value, 60))),
      ];
    if (typeof input.leaderboard === "boolean")
      next.leaderboard = input.leaderboard;
    for (const [field, min, max] of [
      ["feedbackDays", 1, 90],
      ["editHours", 0, 168],
      ["minimumReviews", 1, 50],
      ["dailyCap", 1, 1000],
      ["lowRating", 1, 5],
    ] as const)
      if (input[field] !== undefined)
        next[field] = integer(input[field], min, max, field);
    return this.store.db.manager.save(LearningRules, next);
  }
}

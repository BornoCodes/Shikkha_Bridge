import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import {
  Between,
  DataSource,
  EntityManager,
  In,
  MoreThanOrEqual,
} from "typeorm";
import { Account } from "../accounts/accounts.model";
import { Course } from "../lessons/lessons.model";
import { playbackSegment } from "../lessons/youtube";
import { bundledLessons } from "../../shared/bundled-lessons";
import { str } from "../../shared/fields";
import {
  AttendanceRecord,
  ClassMeeting,
  CourseAssignment,
  CourseEnrollment,
  CourseSubmission,
  LearningAttempt,
  LearningChallenge,
  LearningCourse,
  LearningFreeze,
  LearningNotice,
  LearningRules,
  LearningStar,
} from "./learning.model";

export const day = 86400000;
export const minute = 60000;
export function integer(
  value: unknown,
  min: number,
  max: number,
  label: string,
) {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < min ||
    value > max
  )
    throw new BadRequestException(
      label + " must be between " + min + " and " + max + ".",
    );
  return value;
}
export function choice<T extends string>(
  value: unknown,
  values: readonly T[],
  label: string,
): T {
  if (!values.includes(value as T))
    throw new BadRequestException("Choose a valid " + label + ".");
  return value as T;
}
export function dateTime(value: unknown) {
  const text = str(value, 32);
  if (!/^20\d\d-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d{1,3})?)?Z$/.test(text))
    throw new BadRequestException("Enter a valid date and time.");
  const date = new Date(text);
  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 16) !== text.slice(0, 16)
  )
    throw new BadRequestException("Enter a valid date and time.");
  return date;
}
export function clean(value: string) {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\p{P}\s]+/gu, " ")
    .trim();
}
export const defaults: LearningRules = {
  id: "main",
  stars: {
    lecture: 5,
    quizHigh: 4,
    quizMid: 2,
    first: 2,
    assignment: 5,
    attendance: 2,
    mistake: 2,
    mock: 5,
    improved: 2,
    daily: 1,
    streak: 3,
    review: 1,
    bonus: 5,
  },
  levels: [0, 25, 75, 150, 300],
  badges: { quiz: 1, mistake: 10, streak: 7, attendance: 10 },
  words: ["idiot", "shut up", "stupid"],
  feedbackDays: 14,
  editHours: 48,
  minimumReviews: 3,
  dailyCap: 100,
  lowRating: 3,
  leaderboard: true,
};
export type CourseInfo = {
  id: string;
  owner: string | null;
  title: string;
  subject: string;
  segments: Array<{
    title: string;
    transcript?: string;
    start?: number;
    end?: number;
    questions?: unknown[];
    video?: string;
    youtubeId?: string;
  }>;
};
@Injectable()
export class LearningStore {
  constructor(@InjectDataSource() readonly db: DataSource) {}

  async course(id: string, manager = this.db.manager): Promise<CourseInfo> {
    const bundled = bundledLessons.find((lesson) => lesson.id === id);
    if (bundled)
      return {
        id,
        owner: null,
        title: bundled.title,
        subject: bundled.subject,
        segments: bundled.segments,
      };
    const item = await manager.findOneBy(Course, { id, removed: false });
    if (!item?.data.segments?.length)
      throw new NotFoundException("Course not found.");
    return {
      id,
      owner: item.data.owner ?? null,
      title: item.data.title,
      subject: item.data.subject,
      segments: (item.data.segments as CourseInfo["segments"]).map((segment) => playbackSegment(item.data, { ...segment, transcript: segment.transcript ?? "" })),
    };
  }

  async owned(id: string, teacher: string) {
    const course = await this.course(id);
    if (course.owner !== teacher)
      throw new ForbiddenException("Choose a course you teach.");
    return course;
  }

  async enrolled(course: string, student: string, manager = this.db.manager) {
    if (!(await manager.existsBy(CourseEnrollment, { course, student })))
      throw new ForbiddenException("Join this course first.");
  }

  async enroll(course: string, student: string, manager = this.db.manager) {
    await manager
      .getRepository(CourseEnrollment)
      .createQueryBuilder()
      .insert()
      .values({ course, student })
      .orIgnore()
      .execute();
  }

  async policy(course: string, manager = this.db.manager) {
    return (
      (await manager.findOneBy(LearningCourse, { id: course })) ?? {
        id: course,
        weights: {},
        progressWeights: [20, 30, 30, 20],
        quizDue: null,
        minimum: 75,
        atRisk: 50,
      }
    );
  }

  async rules(manager = this.db.manager) {
    return (await manager.findOneBy(LearningRules, { id: "main" })) ?? defaults;
  }

  async lock(manager: EntityManager, id: string) {
    await manager.getRepository(Account).findOneOrFail({
      where: { id },
      lock: { mode: "pessimistic_write" },
    });
  }

  async notice(
    manager: EntityManager,
    student: string,
    source: string,
    message: string,
    route: string,
  ) {
    await manager
      .getRepository(LearningNotice)
      .createQueryBuilder()
      .insert()
      .values({ student, source, message, route })
      .orIgnore()
      .execute();
  }

  async award(
    manager: EntityManager,
    student: string,
    source: string,
    kind: string,
    reason: string,
    value?: number,
  ) {
    const rules = await this.rules(manager);
    const amount = value ?? rules.stars[kind] ?? 0;
    if (amount <= 0) return;
    const today = new Date().toISOString().slice(0, 10);
    const sum = await manager
      .getRepository(LearningStar)
      .createQueryBuilder("entry")
      .select("COALESCE(SUM(entry.amount),0)", "earned")
      .where("entry.student=:student AND entry.createdAt >= :today", {
        student,
        today,
      })
      .getRawOne();
    if (Number(sum.earned) + amount > rules.dailyCap) return;
    const inserted = await manager
      .getRepository(LearningStar)
      .createQueryBuilder()
      .insert()
      .values({ student, source, kind, reason, amount })
      .orIgnore()
      .execute();
    if (inserted.raw.affectedRows) {
      await this.notice(
        manager,
        student,
        "stars:" + source,
        "+" + amount + " stars · " + reason,
        "stars",
      );
      const total = await manager
        .getRepository(LearningStar)
        .createQueryBuilder("entry")
        .select("COALESCE(SUM(entry.amount),0)", "amount")
        .where("entry.student=:student", { student })
        .getRawOne();
      const points = Number(total.amount);
      const level = rules.levels.findIndex(
        (threshold) => threshold > points - amount && threshold <= points,
      );
      if (level > 0)
        await this.notice(
          manager,
          student,
          "level:" + level,
          "Level up · " +
            ["Beginner", "Learner", "Achiever", "Scholar", "Master"][level],
          "stars",
        );
    }
  }

  async streak(manager: EntityManager, student: string) {
    const stamp = Date.now(),
      today = new Date(stamp).toISOString().slice(0, 10);
    await this.award(
      manager,
      student,
      "daily:" + today,
      "daily",
      "Learning streak",
    );
    const entries = await manager
      .getRepository(LearningStar)
      .createQueryBuilder("entry")
      .select("entry.source", "source")
      .where("entry.student=:student AND entry.kind='daily'", { student })
      .getRawMany<{ source: string }>();
    const frozen = await manager.findBy(LearningFreeze, { student });
    const dates = new Set([
      ...entries.map((entry) => entry.source.slice(6)),
      ...frozen.map((item) => item.date),
    ]);
    let streak = 0;
    while (dates.has(new Date(stamp - streak * day).toISOString().slice(0, 10)))
      streak++;
    if ([7, 14, 30].includes(streak) && entries.length >= streak)
      await this.award(
        manager,
        student,
        "streak:" + streak,
        "streak",
        streak + "-day streak",
      );
  }

  async challengeProgress(
    manager: EntityManager,
    challenge: LearningChallenge,
    student: string,
  ) {
    const range = Between(challenge.createdAt, challenge.ends);
    if (challenge.kind === "quiz" || challenge.kind === "exam") {
      const rows = await manager.findBy(LearningAttempt, {
        student,
        course: challenge.course,
        kind: challenge.kind,
        resultAt: range,
      });
      return challenge.kind === "quiz"
        ? new Set(
            rows
              .filter(
                (row) =>
                  row.result && row.result.score / row.result.marks >= 0.5,
              )
              .map((row) => row.topic),
          ).size
        : rows.length;
    }
    if (challenge.kind === "assignment") {
      const assignments = await manager.findBy(CourseAssignment, {
        course: challenge.course,
      });
      const rows = await manager.findBy(CourseSubmission, {
        student,
        assignment: In(assignments.map((row) => row.id)),
        createdAt: range,
        late: false,
      });
      return new Set(rows.map((row) => row.assignment)).size;
    }
    const meetings = await manager.findBy(ClassMeeting, {
      course: challenge.course,
      when: range,
    });
    return manager.countBy(AttendanceRecord, {
      student,
      meeting: In(meetings.map((row) => row.id)),
      status: "present",
    });
  }

  async challenges(
    manager: EntityManager,
    student: string,
    course: string,
    kind: LearningChallenge["kind"],
  ) {
    const running = await manager.findBy(LearningChallenge, {
      course,
      kind,
      ends: MoreThanOrEqual(new Date()),
    });
    for (const challenge of running)
      if (
        (await this.challengeProgress(manager, challenge, student)) >=
        challenge.target
      )
        await this.award(
          manager,
          student,
          "challenge:" + challenge.id,
          "challenge",
          "Completed " + challenge.title,
          challenge.reward,
        );
  }
}

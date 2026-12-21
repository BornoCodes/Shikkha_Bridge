import { Injectable } from "@nestjs/common";
import { SaleListing } from "../trading/trading.model";
import { studyRequest } from "../study/study-client";
import { LearningStore, clean } from "./learning.store";
import { evidence, priority, readiness } from "./readiness";
import { ExamService } from "./exam.service";
import { TrackersService } from "./trackers.service";
import type { ExamSettings } from "./learning.model";

@Injectable()
export class WeakTopicsService {
  constructor(
    private readonly store: LearningStore,
    private readonly exams: ExamService,
    private readonly trackers: TrackersService,
  ) {}

  async rank(student: string, id?: string, withAI = false) {
    const ids = id
      ? [id]
      : (await this.trackers.courses(student)).map((course) => course.id);
    const courses = await Promise.all(
      ids.map(async (id) => {
        const course = await this.store.course(id);
        const [previous, policy] = await Promise.all([
          evidence(this.store.db.manager, student, id),
          this.store.policy(id),
        ]);
        const settings = {
          topics: course.segments.map((_, index) => index),
          preparation: 60,
        } as ExamSettings;
        const topics = readiness(course, settings, policy.weights, previous);
        return topics.map((topic) => ({
          ...topic,
          course: id,
          courseTitle: course.title,
          subject: course.subject,
          start: course.segments[topic.index].start ?? 0,
          end: course.segments[topic.index].end ?? null,
          reason: !topic.attempts
            ? "No graded work for this topic yet."
            : topic.score === null
              ? "Complete another quiz or mock exam to establish a score."
              : topic.errors +
                " unresolved mistakes across " +
                topic.attempts +
                " graded attempts.",
        }));
      }),
    );
    const rows = courses
      .flat()
      .sort(
        (a, b) =>
          Number(a.score === null) - Number(b.score === null) ||
          priority(b) - priority(a),
      );
    if (!withAI || !id || !rows.some((item) => item.score !== null))
      return rows;
    try {
      const result: unknown = await studyRequest("weak-topics", {
        evidence: JSON.stringify(
          rows.map(({ index, title, score, attempts, errors, trend }) => ({
            index,
            title,
            score,
            attempts,
            errors,
            trend,
          })),
        ).slice(0, 8000),
      });
      const tips = new Map<number, string>();
      if (Array.isArray(result))
        for (const item of result)
          if (
            Number.isInteger(item?.index) &&
            typeof item.tip === "string" &&
            item.tip.trim().length <= 160
          )
            tips.set(item.index, item.tip.trim());
      return rows.map((row) => ({ ...row, tip: tips.get(row.index) }));
    } catch {
      return rows;
    }
  }

  async detail(student: string, id: string, index: number) {
    const row = (await this.rank(student, id, true)).find(
      (item) => item.index === index,
    );
    if (!row) return null;
    const terms = clean(row.title)
      .split(" ")
      .filter((word) => word.length >= 4);
    const notes = (
      await this.store.db
        .getRepository(SaleListing)
        .createQueryBuilder("listing")
        .select([
          "listing.id",
          "listing.title",
          "listing.course",
          "listing.topic",
        ])
        .where(
          "listing.status='live' AND listing.hidden=0 AND listing.ends > :now",
          { now: new Date() },
        )
        .andWhere(
          "(LOWER(listing.course) = LOWER(:course) OR LOWER(listing.course) = LOWER(:subject))",
          { course: row.courseTitle, subject: row.subject },
        )
        .orderBy("listing.created", "DESC")
        .take(40)
        .getMany()
    )
      .filter((note) =>
        terms.some((word) =>
          clean(note.topic + " " + note.title).includes(word),
        ),
      )
      .slice(0, 5);
    const mistakes = (await this.exams.mistakes(student, id)).filter(
      (item) => item.question.topic === index,
    );
    return { row, mistakes, notes };
  }
}

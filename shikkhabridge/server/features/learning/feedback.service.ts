import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { In } from "typeorm";
import { Course } from "../lessons/lessons.model";
import { Account } from "../accounts/accounts.model";
import { str } from "../../shared/fields";
import { day, integer, choice, LearningStore, clean } from "./learning.store";
import {
  AttendanceRecord,
  ClassMeeting,
  CourseEnrollment,
  feedbackTags,
  Input,
  LearningAttempt,
  ratingCategories,
  ReviewReport,
  ReviewSkip,
  ReviewVote,
  TeachingReview,
} from "./learning.model";

type Target = {
  target: string;
  teacher: string;
  course: string;
  title: string;
  at: Date;
};
@Injectable()
export class FeedbackService {
  constructor(private readonly store: LearningStore) {}

  private async targets(student: string): Promise<Target[]> {
    const db = this.store.db.manager;
    const [quizzes, records] = await Promise.all([
      db.findBy(LearningAttempt, { student, kind: "quiz" }),
      db.findBy(AttendanceRecord, { student, status: In(["present", "late"]) }),
    ]);
    const result: Target[] = [];
    for (const id of new Set(quizzes.map((item) => item.course))) {
      const passed = quizzes.filter(
        (item) =>
          item.course === id &&
          item.result &&
          item.result.score / item.result.marks >= 0.5,
      );
      if (!passed.length) continue;
      try {
        const course = await this.store.course(id);
        if (course.owner)
          result.push({
            target: "course:" + id,
            teacher: course.owner,
            course: id,
            title: course.title,
            at: new Date(
              Math.min(...passed.map((item) => item.resultAt!.getTime())),
            ),
          });
      } catch (error) {
        if (!(error instanceof NotFoundException)) throw error;
      }
    }
    const meetings = await db.findBy(ClassMeeting, {
      id: In(records.map((item) => item.meeting)),
    });
    for (const meeting of meetings) {
      if (meeting.when.getTime() + meeting.minutes * 60000 >= Date.now())
        continue;
      try {
        const course = await this.store.course(meeting.course);
        if (course.owner)
          result.push({
            target: "session:" + meeting.id,
            teacher: course.owner,
            course: course.id,
            title: meeting.title,
            at: meeting.when,
          });
      } catch (error) {
        if (!(error instanceof NotFoundException)) throw error;
      }
    }
    return result;
  }

  private tidy(review: TeachingReview, admin = false, own = false) {
    const { student, teacher, ...view } = review;
    return {
      ...view,
      teacher,
      ...(admin ? { student } : {}),
      ...(own ? { mine: true } : {}),
    };
  }

  private async publicRows(rows: TeachingReview[]) {
    const users = await this.store.db.manager.find(Account, {
      select: ["id", "name"],
      where: {
        id: In(rows.filter((row) => !row.anonymous).map((row) => row.student)),
      },
    });
    const labels = new Map(users.map((user) => [user.id, user.name]));
    const votes = await this.store.db.manager.findBy(ReviewVote, {
      review: In(rows.map((row) => row.id)),
    });
    return rows.map((item) => ({
      ...this.tidy(item),
      author: item.anonymous
        ? "Anonymous"
        : (labels.get(item.student) ?? "Student"),
      helpful: votes.filter((vote) => vote.review === item.id).length,
    }));
  }

  async student(student: string) {
    const db = this.store.db.manager;
    const [targets, rows, skips, rules] = await Promise.all([
      this.targets(student),
      db.find(TeachingReview, {
        where: { student },
        order: { createdAt: "DESC" },
      }),
      db.findBy(ReviewSkip, { student }),
      this.store.rules(),
    ]);
    return {
      eligible: targets.filter(
        (item) =>
          Date.now() - item.at.getTime() <= rules.feedbackDays * day &&
          !rows.some((row) => row.target === item.target) &&
          !skips.some((row) => row.target === item.target),
      ),
      reviews: rows.map((item) => ({
        ...this.tidy(item, false, true),
        editable:
          Date.now() - item.createdAt.getTime() <= rules.editHours * 3600000 &&
          item.status !== "removed",
      })),
    };
  }

  async save(student: string, targetId: string, input: Input) {
    const target = (await this.targets(student)).find(
      (item) => item.target === targetId,
    );
    if (!target)
      throw new ForbiddenException(
        "Feedback requires verified attendance or a passed segment quiz.",
      );
    const rating = integer(input.rating, 1, 5, "Rating");
    const fields = input.categories as Input;
    const categories = Object.fromEntries(
      ratingCategories.map((key) => [key, integer(fields?.[key], 1, 5, key)]),
    );
    const tags = Array.isArray(input.tags)
      ? [
          ...new Set(
            input.tags.map((value) =>
              choice(value, feedbackTags, "feedback tag"),
            ),
          ),
        ]
      : [];
    const comment = str(input.comment, 1200, false),
      improvement = str(input.improvement, 600, rating <= 2),
      anonymous = input.anonymous !== false;
    return this.store.db.transaction("READ COMMITTED", async (manager) => {
      await this.store.lock(manager, student);
      const rules = await this.store.rules(manager);
      const previous = await manager.findOneBy(TeachingReview, {
        student,
        target: targetId,
      });
      if (previous) {
        if (
          previous.status === "removed" ||
          Date.now() - previous.createdAt.getTime() > rules.editHours * 3600000
        )
          throw new ConflictException("The review editing window has closed.");
      } else if (Date.now() - target.at.getTime() > rules.feedbackDays * day)
        throw new ConflictException("The feedback window has closed.");
      const status =
        previous?.status === "hidden"
          ? "hidden"
          : rules.words.some(
                (word) =>
                  Boolean(clean(word)) &&
                  clean(comment + " " + improvement).includes(clean(word)),
              )
            ? "pending"
            : "published";
      const { at, ...values } = target;
      const saved = await manager.save(TeachingReview, {
        id: previous?.id,
        ...values,
        student,
        rating,
        categories,
        tags,
        comment,
        improvement,
        anonymous,
        status,
      });
      if (!previous)
        await this.store.award(
          manager,
          student,
          "review:" + saved.id,
          "review",
          "Submitted tutor feedback",
        );
      return this.tidy(saved, false, true);
    });
  }

  async skip(student: string, target: string) {
    if (!(await this.targets(student)).some((item) => item.target === target))
      throw new NotFoundException("Feedback opportunity not found.");
    await this.store.db.manager.upsert(ReviewSkip, { student, target }, [
      "student",
      "target",
    ]);
    return { ok: true };
  }

  async courseRatings() {
    const db = this.store.db.manager;
    const [courses, rules, stats] = await Promise.all([
      db.findBy(Course, { removed: false }),
      this.store.rules(),
      db
        .getRepository(TeachingReview)
        .createQueryBuilder("review")
        .select("review.teacher", "teacher")
        .addSelect("COUNT(*)", "count")
        .addSelect("AVG(review.rating)", "average")
        .where("review.status = 'published'")
        .groupBy("review.teacher")
        .getRawMany(),
    ]);
    const ranked = new Map(
      stats
        .filter((row) => Number(row.count) >= rules.minimumReviews)
        .map((row) => [
          row.teacher,
          {
            count: Number(row.count),
            average: Math.round(Number(row.average) * 10) / 10,
          },
        ]),
    );
    return Object.fromEntries(
      courses.flatMap((course) => {
        const teacher = String(course.data.owner ?? "");
        const result = ranked.get(teacher);
        return result ? [[course.id, { teacher, ...result }]] : [];
      }),
    );
  }

  async profile(teacher: string) {
    const db = this.store.db.manager;
    const rows = await db.find(TeachingReview, {
      where: { teacher, status: "published" },
      order: { createdAt: "DESC" },
    });
    const rules = await this.store.rules();
    if (rows.length < rules.minimumReviews)
      return {
        count: rows.length,
        minimum: rules.minimumReviews,
        average: null,
        categories: {},
        tags: [],
        reviews: [],
      };
    return {
      ...this.aggregate(rows),
      minimum: rules.minimumReviews,
      reviews: await this.publicRows(rows.slice(0, 100)),
    };
  }

  private aggregate(rows: TeachingReview[]) {
    const average = rows.length
      ? Math.round(
          (10 * rows.reduce((sum, item) => sum + item.rating, 0)) / rows.length,
        ) / 10
      : null;
    const categories = Object.fromEntries(
      ratingCategories.map((key) => [
        key,
        rows.length
          ? Math.round(
              (10 *
                rows.reduce(
                  (sum, item) => sum + (item.categories[key] ?? 0),
                  0,
                )) /
                rows.length,
            ) / 10
          : null,
      ]),
    );
    const tags = feedbackTags
      .map((label) => ({
        label,
        count: rows.filter((row) => row.tags.includes(label)).length,
      }))
      .filter((item) => item.count)
      .sort((a, b) => b.count - a.count);
    return { count: rows.length, average, categories, tags };
  }

  async teacher(teacher: string) {
    const rows = await this.store.db.manager.find(TeachingReview, {
      where: { teacher, status: "published" },
      order: { createdAt: "DESC" },
    });
    return { ...this.aggregate(rows), reviews: await this.publicRows(rows) };
  }

  async reply(teacher: string, id: string, text: unknown) {
    const reply = str(text, 600);
    const rules = await this.store.rules();
    if (
      rules.words.some(
        (word) => Boolean(clean(word)) && clean(reply).includes(clean(word)),
      )
    )
      throw new BadRequestException("Edit the reply before posting.");
    const updated = await this.store.db.manager.update(
      TeachingReview,
      { id, teacher, status: "published" },
      { reply },
    );
    if (!updated.affected) throw new NotFoundException("Review not found.");
    return { ok: true };
  }

  async report(actor: string, id: string, reason: unknown) {
    const db = this.store.db.manager;
    const review = await db.findOneBy(TeachingReview, {
      id,
      status: "published",
    });
    if (!review) throw new NotFoundException("Review not found.");
    await db.upsert(
      ReviewReport,
      { review: id, reporter: actor, reason: str(reason, 800) },
      ["review", "reporter"],
    );
    return { ok: true };
  }

  async helpful(student: string, id: string) {
    const db = this.store.db.manager;
    const review = await db.findOneBy(TeachingReview, {
      id,
      status: "published",
    });
    if (!review || review.student === student)
      throw new ForbiddenException("You cannot vote for this review.");
    await db
      .getRepository(ReviewVote)
      .createQueryBuilder()
      .insert()
      .values({ review: id, student })
      .orIgnore()
      .execute();
    return { ok: true };
  }

  async moderation() {
    const db = this.store.db.manager;
    const [reports, reviews, rules] = await Promise.all([
      db.find(ReviewReport, { take: 300 }),
      db.find(TeachingReview, { order: { createdAt: "DESC" } }),
      this.store.rules(),
    ]);
    const table = [...new Set(reviews.map((item) => item.teacher))]
      .map((teacher) => ({
        teacher,
        ...this.aggregate(
          reviews.filter(
            (item) => item.teacher === teacher && item.status === "published",
          ),
        ),
      }))
      .sort((a, b) => (a.average ?? 6) - (b.average ?? 6));
    const accounts = await db.find(Account, {
      select: ["id", "name"],
      where: { id: In(table.map((row) => row.teacher)) },
    });
    const flagged = new Set(reports.map((row) => row.review));
    const stats = {
      ...this.aggregate(reviews.filter((row) => row.status === "published")),
      enrollments: await db.count(CourseEnrollment),
    };
    return {
      rules,
      stats,
      teachers: table.map((item) => ({
        ...item,
        name: accounts.find((row) => row.id === item.teacher)?.name,
        needsAttention:
          item.count >= 10 &&
          item.average !== null &&
          item.average < rules.lowRating,
      })),
      items: reviews
        .filter((row) => row.status === "pending" || flagged.has(row.id))
        .map((row) => ({
          ...this.tidy(row, true),
          reports: reports
            .filter((report) => report.review === row.id)
            .map((report) => report.reason),
        })),
    };
  }

  async moderate(id: string, value: unknown, warn: boolean) {
    const status = choice(
      value,
      ["published", "hidden", "removed"],
      "review status",
    );
    const manager = this.store.db.manager;
    const item = await manager.findOneBy(TeachingReview, { id });
    if (!item) throw new NotFoundException("Review not found.");
    await this.store.db.transaction(async (tx) => {
      await tx.update(TeachingReview, id, { status });
      await tx.delete(ReviewReport, { review: id });
      if (warn)
        await this.store.notice(
          tx,
          item.student,
          "review-warning:" + id,
          "A moderator reviewed your tutor feedback. Please follow the feedback guidelines.",
          "feedback",
        );
    });
    return { ok: true };
  }
}

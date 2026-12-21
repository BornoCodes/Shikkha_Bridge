import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import crypto from "node:crypto";
import { DataSource } from "typeorm";
import { Account } from "../accounts/accounts.model";
import { Course } from "../lessons/lessons.model";
import { Workspace } from "../workspace/workspace.model";
import { MotivationService } from "../motivation/motivation.service";
import { bundledLessons } from "../../shared/bundled-lessons";
import {
  DEFAULT_FEEDBACK_SETTINGS,
  FEEDBACK_TAGS,
  type FeedbackCategories,
  FeedbackConfig,
  type FeedbackSettings,
  StudentWarning,
  TutorReview,
} from "./feedback.model";

function clampRating(v: unknown, fallback = 4) {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n) || n < 1 || n > 5) return fallback;
  return n;
}

@Injectable()
export class TutorFeedbackService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly motivation: MotivationService,
  ) {}

  async getSettings(): Promise<FeedbackSettings> {
    const row = await this.db
      .getRepository(FeedbackConfig)
      .findOneBy({ id: "global" });
    return { ...DEFAULT_FEEDBACK_SETTINGS, ...(row?.settings || {}) };
  }

  async updateSettings(
    admin: Account,
    patch: Partial<FeedbackSettings>,
  ): Promise<FeedbackSettings> {
    if (admin.role !== "admin") throw new ForbiddenException("Admin only.");
    const current = await this.getSettings();
    const next: FeedbackSettings = {
      ...current,
      ...Object.fromEntries(
        Object.entries(patch).filter(([, v]) => v !== undefined),
      ),
    };
    await this.db.getRepository(FeedbackConfig).save({
      id: "global",
      settings: next,
      updatedAt: new Date(),
    });
    return next;
  }

  private sanitizeForNonAdmin(r: TutorReview, viewerId?: string) {
    const isAuthor = viewerId && r.studentId === viewerId;
    return {
      id: r.id,
      tutorName: r.tutorName,
      lessonId: r.lessonId,
      lessonTitle: r.lessonTitle,
      overallRating: r.overallRating,
      categories: r.categories,
      tags: r.tags || [],
      comment: r.comment,
      whatWentWrong: r.whatWentWrong,
      anonymous: r.anonymous,
      authorLabel: r.anonymous ? "Anonymous Student" : r.studentName,
      isMine: Boolean(isAuthor),
      status: r.status,
      tutorReply: r.tutorReply,
      tutorReplyAt: r.tutorReplyAt,
      helpfulCount: (r.helpfulVoterIds || []).length,
      markedHelpful: viewerId
        ? (r.helpfulVoterIds || []).includes(viewerId)
        : false,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    };
  }

  private detectAbuse(text: string, bannedWords: string[]): string | null {
    const lower = text.toLowerCase();
    const hit = bannedWords.find((w) => w && lower.includes(w.toLowerCase()));
    return hit ? `Auto-flagged by word filter ("${hit}")` : null;
  }

  async studentDashboard(student: Account) {
    const ws = (
      await this.db.getRepository(Workspace).findOneBy({ id: student.id })
    )?.data;
    const attempts = Array.isArray(ws?.attempts) ? ws.attempts : [];
    const courses = await this.db.getRepository(Course).find();
    const reviews = await this.db.getRepository(TutorReview).find({
      where: { studentId: student.id },
      order: { createdAt: "DESC" },
    });
    const settings = await this.getSettings();

    const completedLessonIds = new Set<string>(
      attempts.map((a: any) => String(a.lesson)),
    );
    const allCourses = [
      ...courses.map((c) => ({
        id: c.id,
        title: c.data?.title || c.id,
        teacher: c.data?.teacher || "Instructor",
      })),
      ...bundledLessons
        .filter((b) => !courses.some((c) => c.id === b.id))
        .map((b) => ({ id: b.id, title: b.title, teacher: b.teacher })),
    ];
    const eligible = allCourses
      .filter((c) => completedLessonIds.has(c.id))
      .map((c) => {
        const existing = reviews.find((r) => r.lessonId === c.id);
        return {
          lessonId: c.id,
          lessonTitle: c.title,
          tutorName: c.teacher,
          alreadyReviewed: Boolean(existing),
        };
      });

    const editCutoffMs = settings.editWindowHours * 3600 * 1000;
    const myReviews = reviews.map((r) => ({
      ...this.sanitizeForNonAdmin(r, student.id),
      canEdit: Date.now() - new Date(r.createdAt).getTime() <= editCutoffMs,
    }));

    return {
      eligibleLectures: eligible,
      pendingReminders: eligible.filter((e) => !e.alreadyReviewed),
      myReviews,
      availableTags: FEEDBACK_TAGS,
      settings: {
        editWindowHours: settings.editWindowHours,
        feedbackWindowDays: settings.feedbackWindowDays,
      },
    };
  }

  async submitReview(
    student: Account,
    body: {
      lessonId: string;
      overallRating: number;
      categories?: Partial<FeedbackCategories>;
      tags?: string[];
      comment?: string;
      whatWentWrong?: string;
      anonymous?: boolean;
    },
  ) {
    const ws = (
      await this.db.getRepository(Workspace).findOneBy({ id: student.id })
    )?.data;
    const attempts = Array.isArray(ws?.attempts) ? ws.attempts : [];
    const hasCompleted = attempts.some(
      (a: any) => String(a.lesson) === String(body.lessonId),
    );
    if (!hasCompleted) {
      throw new ForbiddenException(
        "You can only rate a tutor after completing at least one segment of their lecture.",
      );
    }

    const course = await this.db
      .getRepository(Course)
      .findOneBy({ id: body.lessonId });
    const bundled = bundledLessons.find((b) => b.id === body.lessonId);
    if (!course && !bundled) throw new BadRequestException("Lecture not found.");
    const tutorName = course?.data?.teacher || bundled?.teacher || "Instructor";
    const lessonTitle = course?.data?.title || bundled?.title || body.lessonId;
    const lessonKey = course?.id || bundled!.id;

    const repo = this.db.getRepository(TutorReview);
    const existing = await repo.findOneBy({
      studentId: student.id,
      lessonId: lessonKey,
      tutorName,
    });
    if (existing) {
      throw new BadRequestException(
        "You have already submitted feedback for this lecture.",
      );
    }

    const overallRating = clampRating(body.overallRating, 0);
    if (overallRating < 1 || overallRating > 5) {
      throw new BadRequestException("Overall star rating (1–5) is required.");
    }
    const comment = String(body.comment || "").trim().slice(0, 1000);
    const whatWentWrong =
      overallRating <= 2
        ? String(body.whatWentWrong || "").trim().slice(0, 600)
        : null;
    if (overallRating <= 2 && !whatWentWrong) {
      throw new BadRequestException(
        "For ratings of 2 stars or below, please share briefly what went wrong.",
      );
    }

    const settings = await this.getSettings();
    const flaggedReason = this.detectAbuse(
      `${comment} ${whatWentWrong || ""}`,
      settings.bannedWords,
    );

    const cat = body.categories || {};
    const review = repo.create({
      id: crypto.randomUUID(),
      studentId: student.id,
      studentName: student.name,
      tutorName,
      tutorId: course?.data?.owner || null,
      lessonId: lessonKey,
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
      tags: Array.isArray(body.tags)
        ? body.tags.filter((t) => (FEEDBACK_TAGS as readonly string[]).includes(t))
        : [],
      comment,
      whatWentWrong,
      anonymous: Boolean(body.anonymous),
      status: flaggedReason ? "Pending" : "Published",
      flaggedReason,
      tutorReply: null,
      tutorReplyAt: null,
      helpfulVoterIds: [],
      reports: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    await repo.save(review);

    const rules = await this.motivation.getRules();
    const tx = await this.motivation.awardOnce(
      student.id,
      rules.feedback,
      "feedback",
      `Submitted tutor feedback for ${lessonTitle}`,
      `feedback:${review.id}`,
    );

    return {
      review: this.sanitizeForNonAdmin(review, student.id),
      starsAwarded: tx?.amount || 0,
      heldForModeration: Boolean(flaggedReason),
    };
  }

  async editReview(
    student: Account,
    reviewId: string,
    body: {
      overallRating?: number;
      categories?: Partial<FeedbackCategories>;
      tags?: string[];
      comment?: string;
      whatWentWrong?: string;
      anonymous?: boolean;
    },
  ) {
    const repo = this.db.getRepository(TutorReview);
    const review = await repo.findOneBy({ id: reviewId });
    if (!review || review.studentId !== student.id) {
      throw new ForbiddenException("Cannot edit this feedback.");
    }
    const settings = await this.getSettings();
    const ageHours =
      (Date.now() - new Date(review.createdAt).getTime()) / 3600000;
    if (ageHours > settings.editWindowHours) {
      throw new BadRequestException(
        `Reviews can only be edited within ${settings.editWindowHours} hours.`,
      );
    }
    if (body.overallRating !== undefined) {
      review.overallRating = clampRating(body.overallRating, review.overallRating);
    }
    if (body.categories) {
      review.categories = { ...review.categories, ...body.categories };
    }
    if (Array.isArray(body.tags)) review.tags = body.tags;
    if (body.comment !== undefined) {
      review.comment = String(body.comment).trim().slice(0, 1000);
    }
    if (body.whatWentWrong !== undefined) {
      review.whatWentWrong = String(body.whatWentWrong).trim().slice(0, 600);
    }
    if (body.anonymous !== undefined) review.anonymous = Boolean(body.anonymous);
    const flagged = this.detectAbuse(
      `${review.comment} ${review.whatWentWrong || ""}`,
      settings.bannedWords,
    );
    if (flagged) {
      review.status = "Pending";
      review.flaggedReason = flagged;
    }
    review.updatedAt = new Date();
    await repo.save(review);
    return { review: this.sanitizeForNonAdmin(review, student.id) };
  }

  async toggleHelpful(account: Account, reviewId: string) {
    const repo = this.db.getRepository(TutorReview);
    const review = await repo.findOneBy({ id: reviewId });
    if (!review) throw new BadRequestException("Review not found.");
    const voters = new Set(review.helpfulVoterIds || []);
    if (voters.has(account.id)) voters.delete(account.id);
    else voters.add(account.id);
    review.helpfulVoterIds = Array.from(voters);
    await repo.save(review);
    return { helpfulCount: review.helpfulVoterIds.length };
  }

  async reportReview(account: Account, reviewId: string, reason: string) {
    const repo = this.db.getRepository(TutorReview);
    const review = await repo.findOneBy({ id: reviewId });
    if (!review) throw new BadRequestException("Review not found.");
    review.reports = [
      ...(review.reports || []),
      {
        reporterId: account.id,
        reason: String(reason || "Inappropriate content").slice(0, 240),
        createdAt: new Date().toISOString(),
      },
    ];
    review.flaggedReason =
      review.flaggedReason || `Reported: ${String(reason || "Inappropriate")}`;
    await repo.save(review);
    return { ok: true };
  }

  async publicTutorProfile(tutorName: string, viewerId?: string) {
    const settings = await this.getSettings();
    const published = await this.db.getRepository(TutorReview).find({
      where: { tutorName, status: "Published" },
      order: { createdAt: "DESC" },
    });
    const visible = published.length >= settings.minPublicReviews;
    const avg = published.length
      ? Math.round(
          (published.reduce((s, r) => s + r.overallRating, 0) /
            published.length) *
            10,
        ) / 10
      : null;
    const tagCounts = new Map<string, number>();
    for (const r of published) {
      for (const t of r.tags || []) tagCounts.set(t, (tagCounts.get(t) || 0) + 1);
    }
    const topTags = Array.from(tagCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([tag, count]) => ({ tag, count }));
    return {
      tutorName,
      reviewCount: published.length,
      averageRating: visible ? avg : null,
      minPublicReviews: settings.minPublicReviews,
      topTags,
      reviews: published.map((r) => this.sanitizeForNonAdmin(r, viewerId)),
    };
  }

  async teacherDashboard(teacher: Account) {
    if (teacher.role !== "teacher" && teacher.role !== "admin") {
      throw new ForbiddenException("Teacher access required.");
    }
    const all = await this.db.getRepository(TutorReview).find({
      where: { tutorName: teacher.name, status: "Published" },
      order: { createdAt: "DESC" },
    });
    const avg = all.length
      ? Math.round(
          (all.reduce((s, r) => s + r.overallRating, 0) / all.length) * 10,
        ) / 10
      : 0;
    const keys: Array<keyof FeedbackCategories> = [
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

    const tagCounts = new Map<string, number>();
    for (const r of all) {
      for (const t of r.tags || []) tagCounts.set(t, (tagCounts.get(t) || 0) + 1);
    }
    const insights: string[] = [];
    const recent6 = all.slice(0, 6);
    const fastCount = recent6.filter((r) => (r.tags || []).includes("Too fast")).length;
    if (fastCount >= 2) {
      insights.push(
        `Students said the pace is too fast in ${fastCount} of the last ${recent6.length} reviews.`,
      );
    }
    const practiceCount = recent6.filter((r) =>
      (r.tags || []).includes("Needed more practice problems"),
    ).length;
    if (practiceCount >= 2) {
      insights.push(
        `Students asked for more practice problems in ${practiceCount} recent sessions.`,
      );
    }
    if (!insights.length && all.length > 0) {
      insights.push("Students are responding well — keep up the clear pacing and examples.");
    }

    return {
      tutorName: teacher.name,
      averageRating: avg,
      reviewCount: all.length,
      categoryAverages,
      tagSummary: Array.from(tagCounts.entries()).map(([tag, count]) => ({
        tag,
        count,
      })),
      insights,
      reviews: all.map((r) => this.sanitizeForNonAdmin(r)),
    };
  }

  async replyToReview(teacher: Account, reviewId: string, reply: string) {
    if (teacher.role !== "teacher" && teacher.role !== "admin") {
      throw new ForbiddenException("Teacher access required.");
    }
    const repo = this.db.getRepository(TutorReview);
    const review = await repo.findOneBy({ id: reviewId });
    if (!review) throw new BadRequestException("Review not found.");
    if (teacher.role === "teacher" && review.tutorName !== teacher.name) {
      throw new ForbiddenException("You can only reply to your own reviews.");
    }
    const text = String(reply || "").trim().slice(0, 600);
    if (!text) throw new BadRequestException("Reply text is required.");
    review.tutorReply = text;
    review.tutorReplyAt = new Date();
    await repo.save(review);
    return { review: this.sanitizeForNonAdmin(review) };
  }

  async adminOverview(admin: Account) {
    if (admin.role !== "admin") throw new ForbiddenException("Admin only.");
    const settings = await this.getSettings();
    const all = await this.db
      .getRepository(TutorReview)
      .find({ order: { createdAt: "DESC" } });
    const published = all.filter((r) => r.status === "Published");
    const avg = published.length
      ? Math.round(
          (published.reduce((s, r) => s + r.overallRating, 0) /
            published.length) *
            10,
        ) / 10
      : 0;
    const repliedCount = published.filter((r) => Boolean(r.tutorReply)).length;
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

    const byTutor = new Map<string, number[]>();
    for (const r of published) {
      const arr = byTutor.get(r.tutorName) || [];
      arr.push(r.overallRating);
      byTutor.set(r.tutorName, arr);
    }
    const flaggedTutors = Array.from(byTutor.entries())
      .map(([tutorName, ratings]) => ({
        tutorName,
        reviewCount: ratings.length,
        averageRating:
          Math.round(
            (ratings.reduce((s, v) => s + v, 0) / ratings.length) * 10,
          ) / 10,
      }))
      .filter(
        (t) =>
          t.reviewCount >= settings.lowRatingAlertMinReviews &&
          t.averageRating < settings.lowRatingAlertThreshold,
      );

    return {
      settings,
      stats: {
        totalReviews: all.length,
        publishedReviews: published.length,
        flaggedReviews: queue.length,
        averageTutorRating: avg,
        tutorResponseRate: published.length
          ? Math.round((repliedCount / published.length) * 100)
          : 0,
      },
      flaggedTutors,
      queue,
    };
  }

  async adminModerate(
    admin: Account,
    reviewId: string,
    action: "approve" | "hide" | "remove" | "warn",
    reason?: string,
  ) {
    if (admin.role !== "admin") throw new ForbiddenException("Admin only.");
    const repo = this.db.getRepository(TutorReview);
    const review = await repo.findOneBy({ id: reviewId });
    if (!review) throw new BadRequestException("Review not found.");
    if (action === "approve") {
      review.status = "Published";
      review.flaggedReason = null;
      review.reports = [];
    } else if (action === "hide") {
      review.status = "Hidden";
    } else if (action === "remove") {
      review.status = "Removed";
    } else if (action === "warn") {
      review.status = "Hidden";
      await this.db.getRepository(StudentWarning).save({
        id: crypto.randomUUID(),
        studentId: review.studentId,
        adminId: admin.id,
        reason: String(reason || "Inappropriate review language"),
        createdAt: new Date(),
      });
    }
    review.updatedAt = new Date();
    await repo.save(review);
    return { ok: true, status: review.status };
  }
}

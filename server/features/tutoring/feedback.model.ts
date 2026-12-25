import { Column, Entity, Index, PrimaryColumn } from "typeorm";

export const FEEDBACK_TAGS = [
  "Easy to follow",
  "Great examples",
  "Too fast",
  "Too slow",
  "Needed more practice problems",
  "Very helpful",
  "Well prepared",
] as const;

export type FeedbackCategories = {
  clarity: number;
  subjectKnowledge: number;
  pace: number;
  engagement: number;
  punctuality: number;
  materials: number;
};

export type FeedbackSettings = {
  feedbackWindowDays: number;
  editWindowHours: number;
  minPublicReviews: number;
  lowRatingAlertThreshold: number;
  lowRatingAlertMinReviews: number;
  bannedWords: string[];
};

export const DEFAULT_FEEDBACK_SETTINGS: FeedbackSettings = {
  feedbackWindowDays: 14,
  editWindowHours: 48,
  minPublicReviews: 3,
  lowRatingAlertThreshold: 3.0,
  lowRatingAlertMinReviews: 10,
  bannedWords: ["stupid", "idiot", "scam", "fraud", "trash", "hate", "dumb"],
};

@Entity("tutor_reviews")
@Index(["studentId", "lessonId", "tutorName"], { unique: true })
export class TutorReview {
  @PrimaryColumn({ type: "varchar", length: 64 })
  id!: string;

  @Index()
  @Column({ type: "varchar", length: 64 })
  studentId!: string;

  @Column({ type: "varchar", length: 120 })
  studentName!: string;

  @Index()
  @Column({ type: "varchar", length: 120 })
  tutorName!: string;

  @Column({ type: "varchar", length: 64, nullable: true })
  tutorId!: string | null;

  @Column({ type: "varchar", length: 64 })
  lessonId!: string;

  @Column({ type: "varchar", length: 180 })
  lessonTitle!: string;

  @Column({ type: "int" })
  overallRating!: number;

  @Column({ type: "json" })
  categories!: FeedbackCategories;

  @Column({ type: "json" })
  tags!: string[];

  @Column({ type: "text" })
  comment!: string;

  @Column({ type: "text", nullable: true })
  whatWentWrong!: string | null;

  @Column({ type: "boolean", default: false })
  anonymous!: boolean;

  @Column({ type: "varchar", length: 24, default: "Published" })
  status!: "Pending" | "Published" | "Hidden" | "Removed";

  @Column({ type: "varchar", length: 240, nullable: true })
  flaggedReason!: string | null;

  @Column({ type: "text", nullable: true })
  tutorReply!: string | null;

  @Column({ type: "datetime", nullable: true })
  tutorReplyAt!: Date | null;

  @Column({ type: "json" })
  helpfulVoterIds!: string[];

  @Column({ type: "json" })
  reports!: Array<{ reporterId: string; reason: string; createdAt: string }>;

  @Column({ type: "datetime" })
  createdAt!: Date;

  @Column({ type: "datetime" })
  updatedAt!: Date;
}

@Entity("feedback_config")
export class FeedbackConfig {
  @PrimaryColumn({ type: "varchar", length: 32 })
  id!: string;

  @Column({ type: "json" })
  settings!: FeedbackSettings;

  @Column({ type: "datetime" })
  updatedAt!: Date;
}

@Entity("student_warnings")
export class StudentWarning {
  @PrimaryColumn({ type: "varchar", length: 64 })
  id!: string;

  @Index()
  @Column({ type: "varchar", length: 64 })
  studentId!: string;

  @Column({ type: "varchar", length: 64 })
  adminId!: string;

  @Column({ type: "varchar", length: 240 })
  reason!: string;

  @Column({ type: "datetime" })
  createdAt!: Date;
}


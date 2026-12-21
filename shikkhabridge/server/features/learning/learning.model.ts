import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryColumn,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from "typeorm";

export const questionTypes = ["mcq", "short", "boolean"] as const;
export const difficulties = ["easy", "medium", "hard"] as const;
export const examModes = ["full", "weak", "quick"] as const;
export const attendanceStatuses = [
  "present",
  "absent",
  "late",
  "excused",
] as const;
export const ratingCategories = [
  "clarity",
  "knowledge",
  "pace",
  "engagement",
  "punctuality",
  "materials",
] as const;
export const feedbackTags = [
  "Easy to follow",
  "Great examples",
  "Too fast",
  "Too slow",
  "Needed more practice problems",
  "Very helpful",
  "Well prepared",
];
export type QuestionType = (typeof questionTypes)[number];
export type Difficulty = (typeof difficulties)[number];
export type AttendanceStatus = (typeof attendanceStatuses)[number];
export type Input = Record<string, unknown>;
export type ExamQuestion = {
  key: string;
  topic: number;
  type: QuestionType;
  difficulty: Difficulty;
  prompt: string;
  options: string[];
  accepted: string[];
  explanation: string;
  timestamp: number;
  marks: number;
  source: "teacher" | "lesson" | "ai";
};
export type ExamSettings = {
  course: string;
  topics: number[];
  difficulty: Difficulty | "mixed";
  types: QuestionType[];
  date: string | null;
  duration: number;
  marks: number;
  preparation: number;
  mode: (typeof examModes)[number];
  repeat: boolean;
  untimed: boolean;
};
export type TopicProgress = {
  index: number;
  title: string;
  weight: number;
  score: number | null;
  attempts: number;
  confidence: string;
  trend: number;
  minutes: number;
  errors: number;
  samples: Array<{ date: Date; percent: number }>;
};
export type ExamResult = {
  score: number;
  marks: number;
  elapsed: number;
  outcomes: Array<"correct" | "wrong" | "skipped">;
  after: TopicProgress[];
};

@Entity()
export class LearningCourse {
  @PrimaryColumn({ length: 40 }) id!: string;
  @Column("json") weights!: Record<string, number>;
  @Column("json") progressWeights!: number[];
  @Column("json", { nullable: true }) quizDue!: Record<string, string> | null;
  @Column("int", { default: 75 }) minimum!: number;
  @Column("int", { default: 50 }) atRisk!: number;
}

@Entity()
export class CourseEnrollment {
  @PrimaryColumn({ length: 40 }) course!: string;
  @PrimaryColumn({ length: 36 }) student!: string;
  @CreateDateColumn() createdAt!: Date;
}

@Entity()
@Index(["course", "topic", "approved"])
export class LearningQuestion {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ length: 40 }) course!: string;
  @Column("int") topic!: number;
  @Column({ default: true }) approved!: boolean;
  @Column("json") question!: ExamQuestion;
  @UpdateDateColumn() updatedAt!: Date;
}

@Entity()
@Index(["course"])
export class OfficialExam {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ length: 40 }) course!: string;
  @Column({ length: 120 }) title!: string;
  @Column("json") settings!: ExamSettings;
  @Column("json", { select: false }) paper!: ExamQuestion[];
  @CreateDateColumn() createdAt!: Date;
}

@Entity()
@Index(["student", "course", "kind"])
@Index(["resultAt", "deadline"])
export class LearningAttempt {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ length: 36 }) student!: string;
  @Column({ length: 40 }) course!: string;
  @Column({ length: 12 }) kind!: "exam" | "quiz" | "revision";
  @Column({ length: 36, type: "varchar", nullable: true }) official!:
    | string
    | null;
  @Column("int", { nullable: true }) topic!: number | null;
  @Column("json") settings!: ExamSettings;
  @Column("json", { select: false }) paper!: ExamQuestion[];
  @Column("json") answers!: Record<number, string>;
  @Column("json") flags!: number[];
  @Column("json") before!: TopicProgress[];
  @Column("json", { nullable: true }) result!: ExamResult | null;
  @Column("datetime", { precision: 3, nullable: true }) deadline!: Date | null;
  @Column("datetime", { precision: 3, nullable: true }) pausedAt!: Date | null;
  @Column("int", { default: 0 }) pausedSeconds!: number;
  @Column("datetime", { precision: 3, nullable: true }) resultAt!: Date | null;
  @CreateDateColumn() createdAt!: Date;
}

@Entity()
@Index(["student", "source"], { unique: true })
@Index(["student", "createdAt"])
export class LearningStar {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ length: 36 }) student!: string;
  @Column({ length: 150 }) source!: string;
  @Column({ length: 20 }) kind!: string;
  @Column({ length: 160 }) reason!: string;
  @Column("int") amount!: number;
  @CreateDateColumn() createdAt!: Date;
}

@Entity()
export class LearningPrivacy {
  @PrimaryColumn({ length: 36 }) student!: string;
  @Column({ default: false }) leaderboard!: boolean;
}

@Entity()
export class LearningRules {
  @PrimaryColumn({ length: 20 }) id!: string;
  @Column("json") stars!: Record<string, number>;
  @Column("json", { nullable: true }) badges!: Record<string, number> | null;
  @Column("json") levels!: number[];
  @Column("json") words!: string[];
  @Column("int") feedbackDays!: number;
  @Column("int") editHours!: number;
  @Column("int") minimumReviews!: number;
  @Column("int") dailyCap!: number;
  @Column("int") lowRating!: number;
  @Column({ default: true }) leaderboard!: boolean;
}

@Entity()
@Index(["course", "when"])
export class ClassMeeting {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ length: 40 }) course!: string;
  @Column({ length: 120 }) title!: string;
  @Column("datetime", { precision: 3 }) when!: Date;
  @Column("int", { default: 60 }) minutes!: number;
  @CreateDateColumn() createdAt!: Date;
}

@Entity()
export class AttendanceRecord {
  @PrimaryColumn({ length: 36 }) meeting!: string;
  @PrimaryColumn({ length: 36 }) student!: string;
  @Column({ length: 10 }) status!: AttendanceStatus;
  @UpdateDateColumn() updatedAt!: Date;
}

@Entity()
export class AttendanceLeave {
  @PrimaryColumn({ length: 36 }) meeting!: string;
  @PrimaryColumn({ length: 36 }) student!: string;
  @Column("text") reason!: string;
  @Column("mediumtext", { nullable: true }) proof!: string | null;
  @Column({ length: 10, default: "pending" }) decision!: string;
  @UpdateDateColumn() updatedAt!: Date;
}

@Entity()
@Index(["course", "due"])
export class CourseAssignment {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ length: 40 }) course!: string;
  @Column({ length: 120 }) title!: string;
  @Column("text") description!: string;
  @Column("mediumtext", { nullable: true, select: false }) attachment!:
    | string
    | null;
  @Column({ default: false }) hasAttachment!: boolean;
  @Column("datetime", { precision: 3 }) due!: Date;
  @Column("int") marks!: number;
  @Column({ default: false }) allowLate!: boolean;
  @CreateDateColumn() createdAt!: Date;
}

@Entity()
@Index(["student", "assignment", "createdAt"])
export class CourseSubmission {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ length: 36 }) assignment!: string;
  @Column({ length: 36 }) student!: string;
  @Column("text") text!: string;
  @Column("mediumtext", { nullable: true, select: false }) attachment!:
    | string
    | null;
  @Column({ default: false }) hasAttachment!: boolean;
  @Column({ default: false }) late!: boolean;
  @Column("int", { nullable: true }) score!: number | null;
  @Column("text", { nullable: true }) feedback!: string | null;
  @CreateDateColumn() createdAt!: Date;
}

@Entity()
export class CourseDraft {
  @PrimaryColumn({ length: 36 }) assignment!: string;
  @PrimaryColumn({ length: 36 }) student!: string;
  @Column("text") text!: string;
  @UpdateDateColumn() updatedAt!: Date;
}

@Entity()
@Index(["course", "createdAt"])
export class LearningAudit {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ length: 40 }) course!: string;
  @Column({ length: 36 }) actor!: string;
  @Column({ length: 36 }) student!: string;
  @Column({ length: 20 }) kind!: string;
  @Column({ length: 36 }) target!: string;
  @Column("json") change!: object;
  @CreateDateColumn() createdAt!: Date;
}

@Entity()
@Index(["student", "source"], { unique: true })
export class LearningNotice {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ length: 36 }) student!: string;
  @Column({ length: 125 }) source!: string;
  @Column({ length: 230 }) message!: string;
  @Column({ length: 20 }) route!: string;
  @Column({ default: false }) read!: boolean;
  @CreateDateColumn() createdAt!: Date;
}

@Entity()
@Index(["student", "target"], { unique: true })
@Index(["teacher", "status"])
export class TeachingReview {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ length: 36 }) student!: string;
  @Column({ length: 36 }) teacher!: string;
  @Column({ length: 40 }) course!: string;
  @Column({ length: 80 }) target!: string;
  @Column({ length: 160 }) title!: string;
  @Column("int") rating!: number;
  @Column("json") categories!: Record<string, number>;
  @Column("json") tags!: string[];
  @Column("text") comment!: string;
  @Column("text") improvement!: string;
  @Column({ default: true }) anonymous!: boolean;
  @Column({ length: 12 }) status!:
    | "pending"
    | "published"
    | "hidden"
    | "removed";
  @Column("text", { nullable: true }) reply!: string | null;
  @CreateDateColumn() createdAt!: Date;
  @UpdateDateColumn() updatedAt!: Date;
}

@Entity()
export class ReviewVote {
  @PrimaryColumn({ length: 36 }) review!: string;
  @PrimaryColumn({ length: 36 }) student!: string;
}

@Entity()
export class ReviewReport {
  @PrimaryColumn({ length: 36 }) review!: string;
  @PrimaryColumn({ length: 36 }) reporter!: string;
  @Column("text") reason!: string;
  @CreateDateColumn() createdAt!: Date;
}

@Entity()
export class ReviewSkip {
  @PrimaryColumn({ length: 36 }) student!: string;
  @PrimaryColumn({ length: 80 }) target!: string;
}

export const challengeKinds = [
  "quiz",
  "exam",
  "assignment",
  "attendance",
] as const;
export type ChallengeKind = (typeof challengeKinds)[number];

@Entity()
@Index(["course", "ends"])
export class LearningChallenge {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ length: 40 }) course!: string;
  @Column({ length: 120 }) title!: string;
  @Column({ length: 16 }) kind!: ChallengeKind;
  @Column("int") target!: number;
  @Column("int") reward!: number;
  @Column("datetime", { precision: 3 }) ends!: Date;
  @CreateDateColumn() createdAt!: Date;
}

@Entity()
export class LearningFreeze {
  @PrimaryColumn({ length: 36 }) student!: string;
  @PrimaryColumn("date") date!: string;
  @CreateDateColumn() createdAt!: Date;
}

export const learningEntities = [
  LearningCourse,
  CourseEnrollment,
  LearningQuestion,
  OfficialExam,
  LearningAttempt,
  LearningStar,
  LearningPrivacy,
  LearningRules,
  ClassMeeting,
  AttendanceRecord,
  AttendanceLeave,
  CourseAssignment,
  CourseSubmission,
  CourseDraft,
  LearningAudit,
  LearningNotice,
  TeachingReview,
  ReviewVote,
  ReviewReport,
  ReviewSkip,
  LearningChallenge,
  LearningFreeze,
];

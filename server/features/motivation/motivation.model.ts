import { Column, Entity, Index, PrimaryColumn } from "typeorm";

export type StarSource =
  | "lecture"
  | "quiz"
  | "assignment"
  | "attendance"
  | "mistake"
  | "exam"
  | "streak"
  | "feedback"
  | "teacher_bonus"
  | "challenge"
  | "help";

export type MotivationRules = {
  lectureSegment: number;
  quiz70Bonus: number;
  quiz90Bonus: number;
  firstAttemptBonus: number;
  assignment: number;
  assignmentHighGradeBonus: number;
  attendance: number;
  mistakeMastered: number;
  mockExam: number;
  dailyStreak: number;
  streak7Bonus: number;
  streak14Bonus: number;
  streak30Bonus: number;
  feedback: number;
  helpOthers: number;
  dailyRepeatableCap: number;
  teacherDailyBonusCap: number;
  leaderboardEnabled: boolean;
};

export const DEFAULT_MOTIVATION_RULES: MotivationRules = {
  lectureSegment: 5,
  quiz70Bonus: 2,
  quiz90Bonus: 4,
  firstAttemptBonus: 2,
  assignment: 5,
  assignmentHighGradeBonus: 3,
  attendance: 2,
  mistakeMastered: 2,
  mockExam: 5,
  dailyStreak: 1,
  streak7Bonus: 10,
  streak14Bonus: 20,
  streak30Bonus: 40,
  feedback: 3,
  helpOthers: 3,
  dailyRepeatableCap: 40,
  teacherDailyBonusCap: 25,
  leaderboardEnabled: true,
};

export const LEVEL_THRESHOLDS = [
  { name: "Beginner", minStars: 0 },
  { name: "Learner", minStars: 25 },
  { name: "Achiever", minStars: 75 },
  { name: "Scholar", minStars: 160 },
  { name: "Master", minStars: 300 },
] as const;

@Entity("star_transactions")
@Index(["studentId", "eventKey"], { unique: true })
export class StarTransaction {
  @PrimaryColumn({ type: "varchar", length: 64 })
  id!: string;

  @Index()
  @Column({ type: "varchar", length: 64 })
  studentId!: string;

  @Column({ type: "int" })
  amount!: number;

  @Column({ type: "varchar", length: 32 })
  source!: StarSource;

  @Column({ type: "varchar", length: 240 })
  reason!: string;

  @Column({ type: "varchar", length: 160 })
  eventKey!: string;

  @Column({ type: "varchar", length: 64, nullable: true })
  awardedBy!: string | null;

  @Column({ type: "datetime" })
  createdAt!: Date;
}

@Entity("student_motivation_profiles")
export class StudentMotivationProfile {
  @PrimaryColumn({ type: "varchar", length: 64 })
  studentId!: string;

  @Column({ type: "boolean", default: true })
  leaderboardOptIn!: boolean;

  @Column({ type: "int", default: 0 })
  currentStreak!: number;

  @Column({ type: "int", default: 0 })
  longestStreak!: number;

  @Column({ type: "int", default: 2 })
  freezeDaysRemaining!: number;

  @Column({ type: "varchar", length: 16, nullable: true })
  lastActiveDate!: string | null;

  @Column({ type: "json" })
  activeDates!: string[];

  @Column({ type: "varchar", length: 32, default: "Beginner" })
  lastCelebratedLevel!: string;
}

@Entity("class_challenges")
export class ClassChallenge {
  @PrimaryColumn({ type: "varchar", length: 64 })
  id!: string;

  @Column({ type: "varchar", length: 64 })
  teacherId!: string;

  @Column({ type: "varchar", length: 120 })
  teacherName!: string;

  @Column({ type: "varchar", length: 180 })
  title!: string;

  @Column({ type: "text" })
  description!: string;

  @Column({ type: "int", default: 15 })
  rewardStars!: number;

  @Column({ type: "varchar", length: 32 })
  dueDate!: string;

  @Column({ type: "json" })
  completedStudentIds!: string[];

  @Column({ type: "datetime" })
  createdAt!: Date;
}

@Entity("motivation_config")
export class MotivationConfig {
  @PrimaryColumn({ type: "varchar", length: 32 })
  id!: string;

  @Column({ type: "json" })
  rules!: MotivationRules;

  @Column({ type: "datetime" })
  updatedAt!: Date;
}


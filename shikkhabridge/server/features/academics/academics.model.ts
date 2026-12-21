import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from "typeorm";
import { Account } from "../accounts/accounts.model";

export const studyGoals = ["exam", "weak", "lessons", "revision"] as const;
export type StudyGoal = (typeof studyGoals)[number];
export type StudyPreferences = {
  subjects: string[];
  difficult: string[];
  goal: StudyGoal;
  days: number[];
  start: string;
  minutes: number;
  examDate: string | null;
  timezone: string;
};

@Entity()
@Index(["ownerId", "archivedAt"])
export class StudyPlan {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ length: 36 }) ownerId!: string;
  @ManyToOne(() => Account, { onDelete: "CASCADE", nullable: false })
  @JoinColumn({ name: "ownerId" })
  owner!: Account;
  @Column("json") preferences!: StudyPreferences;
  @Column("datetime", { precision: 3, nullable: true })
  archivedAt!: Date | null;
  @Column("int", { default: 1 }) version!: number;
  @CreateDateColumn() createdAt!: Date;
  @UpdateDateColumn() updatedAt!: Date;
}

export const studyStatuses = [
  "scheduled",
  "ongoing",
  "completed",
  "skipped",
] as const;
export type StudyStatus = (typeof studyStatuses)[number];

@Entity()
@Index(["planId", "date"])
export class StudySession {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ length: 36 }) planId!: string;
  @ManyToOne(() => StudyPlan, { onDelete: "CASCADE", nullable: false })
  @JoinColumn({ name: "planId" })
  plan!: StudyPlan;
  @Column({ length: 120 }) subject!: string;
  @Column({ length: 160 }) topic!: string;
  @Column("date") date!: string;
  @Column("datetime", { precision: 3 }) startsAt!: Date;
  @Column("int") minutes!: number;
  @Column({ length: 80 }) timezone!: string;
  @Column({ type: "enum", enum: studyStatuses, default: "scheduled" })
  status!: StudyStatus;
  @Column("datetime", { precision: 3, nullable: true })
  completedAt!: Date | null;
  @CreateDateColumn() createdAt!: Date;
  @UpdateDateColumn() updatedAt!: Date;
}

export const taskTypes = [
  "homework",
  "assignment",
  "project",
  "quiz",
  "exam",
  "other",
] as const;
export const taskStatuses = ["not-started", "ongoing", "complete"] as const;
export type TaskType = (typeof taskTypes)[number];
export type TaskStatus = (typeof taskStatuses)[number];

@Entity()
@Index(["ownerId", "dueAt"])
@Index(["nextReminderAt"])
export class AcademicTask {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ length: 36 }) ownerId!: string;
  @ManyToOne(() => Account, { onDelete: "CASCADE", nullable: false })
  @JoinColumn({ name: "ownerId" })
  owner!: Account;
  @Column({ length: 120 }) title!: string;
  @Column({ length: 120 }) subject!: string;
  @Column({ type: "enum", enum: taskTypes }) type!: TaskType;
  @Column({ type: "enum", enum: taskStatuses, default: "not-started" })
  status!: TaskStatus;
  @Column("datetime", { precision: 3, nullable: true })
  completedAt!: Date | null;
  @Column({ type: "varchar", length: 2000, default: "" }) description!: string;
  @Column("date") dueDate!: string;
  @Column({ length: 5 }) dueTime!: string;
  @Column({ length: 80 }) timezone!: string;
  @Column("datetime", { precision: 3 }) dueAt!: Date;
  @Column("datetime", { precision: 3, nullable: true })
  nextReminderAt!: Date | null;
  @CreateDateColumn() createdAt!: Date;
  @UpdateDateColumn() updatedAt!: Date;
}

@Entity()
@Index(["taskId", "stage"], { unique: true })
export class AcademicReminder {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ length: 36 }) taskId!: string;
  @ManyToOne(() => AcademicTask, { onDelete: "CASCADE", nullable: false })
  @JoinColumn({ name: "taskId" })
  task!: AcademicTask;
  @Column("int") stage!: number;
  @Column("datetime", { precision: 3, nullable: true }) readAt!: Date | null;
  @CreateDateColumn() createdAt!: Date;
}

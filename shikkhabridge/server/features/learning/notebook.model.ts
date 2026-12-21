import {
  Column,
  Entity,
  Index,
  PrimaryColumn,
  PrimaryGeneratedColumn,
} from "typeorm";
import type { ExamQuestion } from "./learning.model";

export const masteryTarget = 3;

@Entity()
export class NotebookImport {
  @PrimaryColumn({ length: 36 }) student!: string;
}

@Entity()
@Index(["student", "course", "topic", "questionKey"], { unique: true })
export class NotebookEntry {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ length: 36 }) student!: string;
  @Column({ length: 40 }) course!: string;
  @Column("int") topic!: number;
  @Column({ length: 150 }) questionKey!: string;
  @Column({ length: 120, default: "Uncategorized" }) subject!: string;
  @Column({ length: 180 }) courseTitle!: string;
  @Column({ length: 180 }) topicTitle!: string;
  @Column("json") question!: ExamQuestion;
  @Column({ length: 36 }) attempt!: string;
  @Column("int") index!: number;
  @Column("text") answer!: string;
  @Column("datetime", { precision: 3 }) firstWrong!: Date;
  @Column("datetime", { precision: 3 }) lastWrong!: Date;
  @Column("int", { nullable: true }) end!: number | null;
  @Column("int", { default: 0 }) wrongCount!: number;
  @Column("int", { default: 0 }) streak!: number;
  @Column({ length: 10, default: "new" }) status!:
    "new" | "reviewing" | "mastered";
  @Column({ default: false }) bookmarked!: boolean;
  @Column("text") note!: string;
  @Column({ default: false }) hidden!: boolean;
}

@Entity()
@Index(["student", "at"])
@Index(["entry", "request"], { unique: true })
export class NotebookEvent {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ length: 36 }) entry!: string;
  @Column({ length: 36 }) student!: string;
  @Column({ length: 80 }) request!: string;
  @Column({ length: 10 }) outcome!: "correct" | "wrong";
  @Column({ length: 10 }) kind!: "quiz" | "exam" | "revision";
  @Column("text") answer!: string;
  @Column("datetime", { precision: 3 }) at!: Date;
}

@Entity()
export class NotebookAnnotation {
  @PrimaryColumn({ length: 40 }) course!: string;
  @PrimaryColumn("int") topic!: number;
  @PrimaryColumn({ length: 150 }) questionKey!: string;
  @Column("text") explanation!: string;
  @Column("int") start!: number;
  @Column("int", { nullable: true }) end!: number | null;
}

@Entity()
export class NotebookClassSettings {
  @PrimaryColumn({ length: 40 }) course!: string;
  @Column({ default: false }) named!: boolean;
}

export const notebookEntities = [
  NotebookImport,
  NotebookEntry,
  NotebookEvent,
  NotebookAnnotation,
  NotebookClassSettings,
];

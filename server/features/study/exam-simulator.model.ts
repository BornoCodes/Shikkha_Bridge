import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from "typeorm";

export type SimQuestionType = "mcq" | "true_false" | "short_answer";
export type SimDifficulty = "easy" | "medium" | "hard";

export type SimQuestionRecord = {
  id: string;
  topic: string;
  type: SimQuestionType;
  difficulty: SimDifficulty;
  marks: number;
  prompt: string;
  options?: string[];
  correctIndex?: number;
  expectedAnswer?: string;
  keywords?: string[];
  explanation: string;
  lessonId?: string;
  videoTimestamp?: number;
  source: "bank" | "teacher" | "ai";
};

@Entity()
@Index(["course", "topic"])
export class QuestionBankItem {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ length: 48 }) teacherId!: string;
  @Column({ length: 80 }) course!: string;
  @Column({ length: 120 }) topic!: string;
  @Column({ length: 20 }) type!: SimQuestionType;
  @Column({ length: 16 }) difficulty!: SimDifficulty;
  @Column("int", { default: 2 }) marks!: number;
  @Column("text") prompt!: string;
  @Column("json", { nullable: true }) options!: string[] | null;
  @Column("int", { nullable: true }) correctIndex!: number | null;
  @Column("text", { nullable: true }) expectedAnswer!: string | null;
  @Column("json", { nullable: true }) keywords!: string[] | null;
  @Column("text") explanation!: string;
  @Column({ type: "varchar", length: 64, nullable: true }) lessonId!:
    string | null;
  @Column("int", { default: 0 }) videoTimestamp!: number;
  @Column({ default: true }) approved!: boolean;
  @Column({ default: false }) aiGenerated!: boolean;
  @CreateDateColumn() createdAt!: Date;
}

@Entity()
@Index(["studentId", "startedAt"])
export class MockExamSession {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ length: 48 }) studentId!: string;
  @Column({ length: 160 }) title!: string;
  @Column({ length: 20 }) mode!: "full" | "weak_only" | "quick_10";
  @Column({ length: 16 }) difficulty!: "easy" | "medium" | "hard" | "mix";
  @Column("json") syllabusTopics!: string[];
  @Column("int") durationMinutes!: number;
  @Column({ default: false }) untimed!: boolean;
  @Column("int") totalMarks!: number;
  @Column("json") questions!: SimQuestionRecord[];
  @Column("json") answers!: Record<string, string | number>;
  @Column("json") flaggedIds!: string[];
  @Column({ length: 16, default: "in_progress" }) status!:
    | "in_progress"
    | "submitted";
  @CreateDateColumn() startedAt!: Date;
  @Column("datetime", { nullable: true }) expiresAt!: Date | null;
  @Column("datetime", { nullable: true }) submittedAt!: Date | null;
  @Column("int", { nullable: true }) score!: number | null;
  @Column("int", { nullable: true }) percentage!: number | null;
  @Column({ type: "varchar", length: 40, nullable: true }) predictedRange!:
    string | null;
  @Column("int", { nullable: true }) readinessBefore!: number | null;
  @Column("int", { nullable: true }) readinessAfter!: number | null;
  @Column("json", { nullable: true }) topicBreakdown!: unknown[] | null;
  @Column("json", { nullable: true }) results!: unknown[] | null;
  @Column("json", { nullable: true }) nextStudyPlan!: unknown[] | null;
}

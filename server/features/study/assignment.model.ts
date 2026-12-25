import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from "typeorm";

export type AssignmentQuestionType =
  | "mcq"
  | "true_false"
  | "short_answer"
  | "conceptual"
  | "application";

export type AssignmentQuestion = {
  id: string;
  type: AssignmentQuestionType;
  prompt: string;
  marks: number;
  options?: string[];
  correctIndex?: number;
  expectedAnswer?: string;
  keywords?: string[];
  explanation: string;
};

export type QuestionGradeResult = {
  questionId: string;
  type: AssignmentQuestionType;
  isObjective: boolean;
  correct?: boolean;
  earnedMarks: number;
  maxMarks: number;
  studentAnswer: string | number | null;
  expectedAnswer?: string;
  explanation: string;
  feedback: string;
};

@Entity()
@Index(["courseId"])
@Index(["teacherId"])
export class LessonAssignment {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ length: 48 }) courseId!: string;
  @Column({ length: 48 }) teacherId!: string;
  @Column({ length: 120 }) teacherName!: string;
  @Column({ length: 160 }) title!: string;
  @Column({ length: 80 }) subject!: string;
  @Column({ length: 16, default: "draft" }) status!: "draft" | "approved";
  @Column("json") questions!: AssignmentQuestion[];
  @Column("int", { default: 0 }) totalMarks!: number;
  @Column("int", { default: 0 }) objectiveMarks!: number;
  @CreateDateColumn() createdAt!: Date;
  @UpdateDateColumn() updatedAt!: Date;
  @Column("datetime", { nullable: true }) approvedAt!: Date | null;
}

@Entity()
@Index(["assignmentId", "studentId"])
export class AssignmentSubmission {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ length: 48 }) assignmentId!: string;
  @Column({ length: 48 }) courseId!: string;
  @Column({ length: 48 }) studentId!: string;
  @Column({ length: 120 }) studentName!: string;
  @Column("json") answers!: Record<string, string | number>;
  @Column("int", { default: 0 }) objectiveScore!: number;
  @Column("int", { default: 0 }) objectiveTotal!: number;
  @Column("int", { default: 0 }) subjectiveScore!: number;
  @Column("int", { default: 0 }) subjectiveTotal!: number;
  @Column("int", { default: 0 }) totalScore!: number;
  @Column("int", { default: 0 }) totalMarks!: number;
  @Column("json") questionResults!: QuestionGradeResult[];
  @Column("text") overallFeedback!: string;
  @CreateDateColumn() submittedAt!: Date;
}

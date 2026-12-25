import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryColumn,
  PrimaryGeneratedColumn,
} from "typeorm";

export type AttendanceStatus = "present" | "absent" | "late" | "excused";

@Entity()
@Index(["studentId", "sessionDate"])
export class AttendanceRecord {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ length: 48 }) studentId!: string;
  @Column({ length: 120 }) studentName!: string;
  @Column({ length: 80 }) course!: string;
  @Column({ length: 160 }) sessionTitle!: string;
  @Column({ length: 16 }) sessionDate!: string;
  @Column({ length: 16 }) status!: AttendanceStatus;
  @Column({ length: 48 }) recordedBy!: string;
  @Column({ type: "varchar", length: 300, nullable: true }) note!:
    string | null;
  @CreateDateColumn() createdAt!: Date;
}

@Entity()
@Index(["studentId"])
export class AbsenceLeaveRequest {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ length: 48 }) studentId!: string;
  @Column({ length: 120 }) studentName!: string;
  @Column({ length: 80 }) course!: string;
  @Column({ length: 16 }) sessionDate!: string;
  @Column({ length: 400 }) reason!: string;
  @Column({ type: "varchar", length: 300, nullable: true }) proofNote!:
    string | null;
  @Column({ length: 16, default: "pending" }) status!:
    | "pending"
    | "approved"
    | "rejected";
  @Column({ type: "varchar", length: 48, nullable: true }) reviewedBy!:
    string | null;
  @CreateDateColumn() createdAt!: Date;
}

@Entity()
export class TrackerConfig {
  @PrimaryColumn({ length: 24 }) id!: string;
  @Column("json") weights!: {
    attendance: number;
    quizzes: number;
    assignments: number;
    lectures: number;
  };
  @Column("int", { default: 75 }) minAttendancePct!: number;
  @Column("int", { default: 60 }) atRiskQuizPct!: number;
}

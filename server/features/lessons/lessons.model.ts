import {
  Column,
  Entity,
  PrimaryGeneratedColumn,
  PrimaryColumn,
  Index,
} from "typeorm";

@Entity()
export class TranscriptApiSetting {
  @PrimaryColumn({ length: 40 }) id!: string;
  @Column("text") encryptedKey!: string;
}

@Entity()
export class Course {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column("json") data!: Record<string, any>;
  @Column({ default: false }) removed!: boolean;
}

@Entity()
export class LessonTranscript {
  @PrimaryColumn({ length: 80 }) id!: string;
  @Column("mediumtext") text!: string;
}

@Entity()
export class YouTubeConnection {
  @PrimaryColumn({ length: 36 }) teacher!: string;
  @Column("text") encryptedRefreshToken!: string;
}

@Entity()
export class YouTubeAuthorization {
  @PrimaryColumn({ length: 64 }) state!: string;
  @Column({ length: 36 }) teacher!: string;
  @Column({ length: 64 }) browser!: string;
  @Column({ length: 80 }) verifier!: string;
  @Column("datetime") expires!: Date;
}

export type PreparedQuestion = {
  prompt: string;
  options: string[];
  correct: number;
  explanation: string;
  timestamp: number;
};

export type StructuredSummary = {
  sessionOverview: string;
  keyTopics: string[];
  importantConcepts: Array<{ term: string; explanation: string }>;
  keyTakeaways: string[];
  conclusion: string;
  text?: string;
};

@Entity()
@Index(["course"])
export class SegmentMaterials {
  @PrimaryColumn({ length: 48 }) id!: string;
  @Column({ length: 36 }) course!: string;
  @Column("int") segment!: number;
  @Column({ length: 16 }) status!:
    "queued" | "processing" | "ready" | "blocked" | "failed";
  @Column({ type: "varchar", length: 220, nullable: true }) message!:
    string | null;
  @Column({ type: "varchar", length: 36, nullable: true }) lease!:
    string | null;
  @Column("datetime", { nullable: true }) leaseUntil!: Date | null;
  @Column("mediumtext", { nullable: true }) transcript!: string | null;
  @Column("json", { nullable: true }) notes!: string[] | null;
  @Column("text", { nullable: true }) summary!: string | null;
  @Column("json", { nullable: true }) structuredSummary!:
    StructuredSummary | null;
  @Column("json", { nullable: true }) quiz!: PreparedQuestion[] | null;
}

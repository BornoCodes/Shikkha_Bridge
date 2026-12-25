import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from "typeorm";

export type NoteChecklist = {
  relevant: boolean;
  readable: boolean;
  matchesPreview: boolean;
  original: boolean;
  appropriate: boolean;
};

@Entity()
@Index(["createdAt"])
export class AdminAuditLog {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ length: 48 }) adminId!: string;
  @Column({ length: 120 }) adminName!: string;
  @Column({ length: 64 }) action!: string;
  @Column({ length: 32 }) targetType!: string;
  @Column({ length: 64 }) targetId!: string;
  @Column({ length: 400 }) reason!: string;
  @Column("json", { nullable: true }) details!: Record<string, unknown> | null;
  @CreateDateColumn() createdAt!: Date;
}

@Entity()
@Index(["noteId"])
export class NoteReviewDecision {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ length: 64 }) noteId!: string;
  @Column({ length: 48 }) sellerId!: string;
  @Column({ length: 48 }) reviewerId!: string;
  @Column({ length: 120 }) reviewerName!: string;
  @Column({ length: 24 }) decision!:
    | "approve"
    | "reject"
    | "remove"
    | "warn"
    | "suspend"
    | "refund"
    | "dismiss";
  @Column({ length: 500 }) reason!: string;
  @Column("json") checklist!: NoteChecklist;
  @CreateDateColumn() createdAt!: Date;
}

@Entity()
@Index(["sellerId"])
export class SellerStrike {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ length: 48 }) sellerId!: string;
  @Column({ length: 120 }) sellerName!: string;
  @Column({ length: 64 }) noteId!: string;
  @Column({ length: 400 }) reason!: string;
  @Column({ length: 48 }) adminId!: string;
  @CreateDateColumn() createdAt!: Date;
}

@Entity()
@Index(["status"])
export class ContentFlag {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ length: 24 }) contentType!:
    | "notes"
    | "lesson"
    | "comment"
    | "post"
    | "profile"
    | "message";
  @Column({ length: 64 }) contentId!: string;
  @Column({ length: 160 }) contentTitle!: string;
  @Column({ length: 500 }) contentPreview!: string;
  @Column({ length: 48 }) ownerId!: string;
  @Column({ length: 120 }) ownerName!: string;
  @Column("json") reporters!: Array<{
    userId: string;
    reason: string;
    comment: string;
    at: string;
  }>;
  @Column({ length: 24, default: "open" }) status!:
    | "open"
    | "auto_hidden"
    | "removed"
    | "dismissed"
    | "appealed";
  @Column({ type: "varchar", length: 400, nullable: true }) appealNote!:
    string | null;
  @CreateDateColumn() createdAt!: Date;
  @UpdateDateColumn() updatedAt!: Date;
}

@Entity()
@Index(["status"])
export class AdminDisputeCase {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ length: 24 }) type!:
    | "payment"
    | "fake_notes"
    | "session_no_show"
    | "quality";
  @Column({ length: 48 }) buyerId!: string;
  @Column({ length: 120 }) buyerName!: string;
  @Column({ length: 48 }) sellerId!: string;
  @Column({ length: 120 }) sellerName!: string;
  @Column({ length: 64 }) listingId!: string;
  @Column({ length: 160 }) listingTitle!: string;
  @Column("int") amount!: number;
  @Column({ length: 24, default: "open" }) status!:
    | "open"
    | "under_review"
    | "awaiting_response"
    | "resolved"
    | "closed";
  @Column({ type: "varchar", length: 24, nullable: true }) outcome!:
    | "full_refund"
    | "partial_refund"
    | "release_seller"
    | "reject"
    | null;
  @Column("int", { default: 0 }) refundAmount!: number;
  @Column({ type: "varchar", length: 600, nullable: true }) decisionNote!:
    string | null;
  @Column("json") timeline!: Array<{
    actor: string;
    event: string;
    at: string;
  }>;
  @CreateDateColumn() createdAt!: Date;
  @UpdateDateColumn() updatedAt!: Date;
}

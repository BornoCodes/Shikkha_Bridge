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

export type RevisionStatus = "unreviewed" | "known" | "review";

@Entity()
@Index(["ownerId", "savedAt", "updatedAt"])
@Index(["savedAt", "createdAt"])
export class FlashcardCollection {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ length: 36 }) ownerId!: string;
  @ManyToOne(() => Account, { onDelete: "CASCADE", nullable: false })
  @JoinColumn({ name: "ownerId" })
  owner!: Account;
  @Column({ length: 120 }) title!: string;
  @Column({ length: 40 }) lessonId!: string;
  @Column({ length: 160 }) lessonTitle!: string;
  @Column({ length: 120 }) course!: string;
  @Column("int", { nullable: true }) segment!: number | null;
  @Column("varchar", { length: 160, nullable: true }) segmentTitle!:
    | string
    | null;
  @Column("datetime", { precision: 3, nullable: true }) savedAt!: Date | null;
  @CreateDateColumn({ type: "datetime", precision: 6 }) createdAt!: Date;
  @UpdateDateColumn({ type: "datetime", precision: 6 }) updatedAt!: Date;
}

@Entity()
@Index(["collectionId", "position"], { unique: true })
export class Flashcard {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ length: 36 }) collectionId!: string;
  @ManyToOne(() => FlashcardCollection, {
    onDelete: "CASCADE",
    nullable: false,
  })
  @JoinColumn({ name: "collectionId" })
  collection!: FlashcardCollection;
  @Column("int") position!: number;
  @Column({ length: 180 }) front!: string;
  @Column({ length: 320 }) back!: string;
  @Column({
    type: "enum",
    enum: ["unreviewed", "known", "review"],
    default: "unreviewed",
  })
  status!: RevisionStatus;
  @CreateDateColumn({ type: "datetime", precision: 6 }) createdAt!: Date;
  @UpdateDateColumn({ type: "datetime", precision: 6 }) updatedAt!: Date;
}

import { Column, Entity, PrimaryGeneratedColumn, Index } from "typeorm";

@Entity()
export class ConsultationSlot {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column() tutor!: string;
  @Column({ nullable: true, type: "varchar" }) student!: string | null;
  @Column() topic!: string;
  @Column("int", { default: 0 }) price!: number;
  @Column("datetime", { precision: 3 }) starts!: Date;
  @Column("datetime", { precision: 3 }) ends!: Date;
  // These historical columns preserve the existing booking schema during upgrades.
  @Column("int", { default: 0 }) revision!: number;
  @Column("mediumtext", { nullable: true }) offer!: string | null;
  @Column("mediumtext", { nullable: true }) answer!: string | null;
}

@Entity()
@Index(["tutor", "student"], { unique: true })
export class TutorChat {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ length: 36 }) tutor!: string;
  @Column({ length: 36 }) student!: string;
  @Column({ nullable: true, type: "varchar", length: 120 }) meetUrl!:
    string | null;
  @Column("datetime", { precision: 3 }) updated!: Date;
}

@Entity()
@Index(["chat", "id"])
export class TutorMessage {
  @PrimaryGeneratedColumn() id!: number;
  @Column({ length: 36 }) chat!: string;
  @Column({ length: 36 }) sender!: string;
  @Column({ type: "text" }) body!: string;
  @Column("datetime", { precision: 3 }) sent!: Date;
}

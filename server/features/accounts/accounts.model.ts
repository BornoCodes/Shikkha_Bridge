import { Column, Entity, PrimaryGeneratedColumn } from "typeorm";

@Entity()
export class Account {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ unique: true }) email!: string;
  @Column() name!: string;
  @Column() password!: string;
  @Column() role!: string;
  @Column({ default: true }) approved!: boolean;
}

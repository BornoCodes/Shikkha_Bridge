import { Column, Entity, PrimaryColumn } from "typeorm";

@Entity()
export class Report {
  @PrimaryColumn() id!: string;
  @Column() kind!: string;
  @Column() title!: string;
}

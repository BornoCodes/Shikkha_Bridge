import { Column, Entity, PrimaryColumn } from "typeorm";

@Entity()
export class Workspace {
  @PrimaryColumn() id!: string;
  @Column("json") data!: Record<string, any>;
}

import { Column, Entity, PrimaryGeneratedColumn, PrimaryColumn } from "typeorm";

export type Payment = {
  id: string;
  invoice: string;
  status: "pending" | "paid";
  url: string;
  transaction?: string;
};

export type PostData = {
  title: string;
  subject: string;
  body: string;
  author: string;
  file?: string;
  filename?: string;
  votes: Record<string, number>;
  comments: string[];
  ends: number;
  bid: number;
  bidder?: string;
  payment?: Payment;
  reports: string[];
  dispute?: string;
};

@Entity()
export class MarketPost {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column() owner!: string;
  @Column("json") data!: PostData;
  @Column({ default: false }) removed!: boolean;
}

@Entity()
export class Payout {
  @PrimaryColumn({ length: 40 }) id!: string; // One settlement per auction.
  @Column() seller!: string;
  @Column() destination!: string;
  @Column("int") amount!: number;
  @Column() paymentReference!: string;
  @Column() status!: "requested" | "pending" | "paid" | "failed";
  @Column({ nullable: true, type: "varchar" }) reference?: string;
}

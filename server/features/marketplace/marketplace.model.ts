import { Column, Entity, PrimaryGeneratedColumn, PrimaryColumn } from "typeorm";

export type NoteStatus = "requested" | "preparing" | "published";

export type BidEntry = {
  bidderId: string;
  bidderName: string;
  amount: number;
  placedAt: number;
};

export type Payment = {
  id: string;
  invoice: string;
  provider?: "sslcommerz" | "sslcommerz_sandbox" | "bkash" | "bkash_sandbox";
  method?: string;
  status: "pending" | "paid" | "failed" | "cancelled";
  url: string;
  transaction?: string;
  valId?: string;
  paidAt?: number;
};

export type NoteReview = {
  studentId: string;
  studentName: string;
  rating: number;
  text: string;
  createdAt: string;
};

export type PostData = {
  title: string;
  subject: string;
  body: string;
  author: string;
  status?: NoteStatus;
  requesters?: string[];
  threshold?: number;
  thresholdReachedAt?: number;
  teacherId?: string;
  teacherName?: string;
  notesContent?: string;
  file?: string;
  filename?: string;
  publishedAt?: number;
  startingBid?: number;
  biddingDurationMinutes?: number;
  votes: Record<string, number>;
  comments: string[];
  ends: number;
  bid: number;
  bidder?: string;
  bidderName?: string;
  bids?: BidEntry[];
  payment?: Payment;
  reports: string[];
  dispute?: string;
  noteReviews?: NoteReview[];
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

import {
  Column,
  Entity,
  Index,
  PrimaryColumn,
  PrimaryGeneratedColumn,
} from "typeorm";

@Entity()
export class TradingRules {
  @PrimaryColumn() id!: string;
  @Column({ nullable: true, type: "boolean" }) sandboxMode!: boolean | null;
  @Column("int", { default: 1000 }) commissionBps!: number;
  @Column("int", { default: 10 }) threshold!: number;
  @Column("int", { default: 168 }) collectionHours!: number;
  @Column("int", { default: 48 }) submissionHours!: number;
  @Column("int", { default: 100 }) increment!: number;
  @Column("int", { default: 1000 }) minTopUp!: number;
  @Column("int", { default: 5000 }) minWithdrawal!: number;
  @Column("int", { default: 24 }) reviewHours!: number;
  @Column({ default: true }) joinersOnly!: boolean;
  @Column({ default: false }) useAverageBudget!: boolean;
}

@Entity()
@Index(["status", "ends"])
@Index(["requestId"])
export class SaleListing {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ length: 36 }) seller!: string;
  @Column({ length: 36, nullable: true, type: "varchar" }) requestId!:
    | string
    | null;
  @Column() title!: string;
  @Column() course!: string;
  @Column() topic!: string;
  @Column("text") description!: string;
  @Column("mediumtext", { select: false }) pdf!: string;
  @Column() filename!: string;
  @Column("mediumtext", { nullable: true, select: false }) preview!:
    | string
    | null;
  @Column("mediumtext", { nullable: true }) thumbnail!: string | null;
  @Column("int") base!: number;
  @Column("int", { nullable: true }) reserve!: number | null;
  @Column("int", { nullable: true }) buyNow!: number | null;
  @Column("int") increment!: number;
  @Column("int") duration!: number;
  @Column("int", { default: 0 }) price!: number;
  @Column("int", { default: 0 }) bidCount!: number;
  @Column("int", { default: 0 }) leaderCap!: number;
  @Column({ length: 36, nullable: true, type: "varchar" }) leader!:
    | string
    | null;
  @Column({ default: false }) approved!: boolean;
  @Column({ default: false }) hidden!: boolean;
  @Column({ length: 16 }) status!:
    | "draft"
    | "pending"
    | "live"
    | "sold"
    | "expired"
    | "cancelled";
  @Column("datetime", { precision: 3 }) created!: Date;
  @Column("datetime", { precision: 3, nullable: true }) ends!: Date | null;
}

@Entity()
@Index(["listing", "id"])
export class SaleBid {
  @PrimaryGeneratedColumn() id!: number;
  @Column({ length: 36 }) listing!: string;
  @Column({ length: 36 }) bidder!: string;
  @Column("int") amount!: number;
  @Column({ default: false }) automatic!: boolean;
  @Column("datetime", { precision: 3 }) created!: Date;
}

@Entity()
export class SaleWatch {
  @PrimaryColumn({ length: 36 }) listing!: string;
  @PrimaryColumn({ length: 36 }) account!: string;
  @Column("datetime", { precision: 3, nullable: true })
  remindedFor!: Date | null;
}

@Entity()
@Index(["status", "deadline"])
export class NoteDemand {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ length: 36 }) creator!: string;
  @Column() course!: string;
  @Column() topic!: string;
  @Column("text") description!: string;
  @Column("int") threshold!: number;
  @Column({ default: false }) important!: boolean;
  @Column({ length: 16 }) status!:
    | "collecting"
    | "threshold"
    | "bidding"
    | "fulfilled"
    | "expired"
    | "removed";
  @Column("datetime", { precision: 3 }) created!: Date;
  @Column("datetime", { precision: 3 }) deadline!: Date;
  @Column("datetime", { precision: 3, nullable: true }) reached!: Date | null;
}

@Entity()
export class DemandJoin {
  @PrimaryColumn({ length: 36 }) requestId!: string;
  @PrimaryColumn({ length: 36 }) account!: string;
  @Column("int", { nullable: true }) budget!: number | null;
}

@Entity()
export class DemandClaim {
  @PrimaryColumn({ length: 36 }) requestId!: string;
  @PrimaryColumn({ length: 36 }) seller!: string;
}

@Entity()
@Index(["status", "releaseAt"])
@Index(["seller"])
@Index(["buyer"])
export class SalePurchase {
  @Column({ length: 12, default: "notes" }) kind!: "notes" | "consultation";
  @PrimaryColumn({ length: 36 }) listing!: string;
  @Column({ length: 36 }) buyer!: string;
  @Column({ length: 36 }) seller!: string;
  @Column("int") amount!: number;
  @Column("int") commissionBps!: number;
  @Column("int", { default: 0 }) commission!: number;
  @Column("int", { default: 0 }) refunded!: number;
  @Column({ length: 12 }) status!:
    | "escrow"
    | "released"
    | "disputed"
    | "refunded";
  @Column("datetime", { precision: 3 }) created!: Date;
  @Column("datetime", { precision: 3 }) releaseAt!: Date;
  @Column("text", { nullable: true }) dispute!: string | null;
  @Column("int", { nullable: true }) rating!: number | null;
  @Column("text", { nullable: true }) review!: string | null;
}

@Entity()
@Index(["debit"])
@Index(["credit"])
export class WalletMovement {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ length: 85 }) debit!: string;
  @Column({ length: 85 }) credit!: string;
  @Column("int") amount!: number;
  @Column({ length: 30 }) kind!: string;
  @Column({ length: 36 }) reference!: string;
  @Column("datetime", { precision: 3 }) created!: Date;
}

@Entity()
@Index(["account", "nonce"], { unique: true })
@Index(["providerPayment"], { unique: true })
@Index(["providerTransaction"], { unique: true })
@Index(["status", "expires"])
export class WalletOrder {
  @Column({ length: 36, type: "varchar", nullable: true }) consultation!:
    | string
    | null;
  @Column({ length: 48, type: "varchar", nullable: true }) gatewayIssue!:
    | string
    | null;
  @Column("datetime", { precision: 3, nullable: true }) checked!: Date | null;
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ length: 36 }) account!: string;
  @Column({ length: 70 }) nonce!: string;
  @Column({ length: 36, type: "varchar", nullable: true }) listing!:
    | string
    | null;
  @Column("int") amount!: number;
  @Column({ length: 15 }) status!:
    | "pending"
    | "successful"
    | "failed"
    | "cancelled"
    | "expired"
    | "refunded";
  @Column({ length: 12 }) gateway!: "bkash" | "sandbox";
  @Column({ type: "varchar", length: 160, nullable: true }) providerPayment!:
    | string
    | null;
  @Column({ type: "varchar", length: 160, nullable: true })
  providerTransaction!: string | null;
  @Column("text", { nullable: true }) checkoutUrl!: string | null;
  @Column("datetime", { precision: 3 }) created!: Date;
  @Column("datetime", { precision: 3 }) expires!: Date;
}

@Entity()
export class TradingAccount {
  @PrimaryColumn({ length: 36 }) id!: string;
  @Column({ default: false }) suspended!: boolean;
  @Column({ length: 160, type: "varchar", nullable: true, select: false })
  method!: string | null;
  @Column({ length: 18, type: "varchar", nullable: true }) methodLabel!:
    | string
    | null;
}

@Entity()
@Index(["account", "status"])
export class WalletWithdrawal {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ length: 36 }) account!: string;
  @Column("int") amount!: number;
  @Column({ length: 160, select: false }) method!: string;
  @Column({ length: 18 }) methodLabel!: string;
  @Column({ length: 12 }) status!:
    | "requested"
    | "approved"
    | "paid"
    | "rejected";
  @Column({ length: 160, type: "varchar", nullable: true }) reference!:
    | string
    | null;
  @Column("datetime", { precision: 3 }) created!: Date;
}

@Entity()
@Index(["account", "id"])
export class TradingNotice {
  @PrimaryGeneratedColumn() id!: number;
  @Column({ length: 36 }) account!: string;
  @Column({ length: 18 }) target!:
    | "trade"
    | "requests"
    | "wallet"
    | "purchases";
  @Column() message!: string;
  @Column({ default: false }) read!: boolean;
  @Column("datetime", { precision: 3 }) created!: Date;
}

@Entity()
export class ListingReport {
  @PrimaryColumn({ length: 36 }) listing!: string;
  @PrimaryColumn({ length: 36 }) account!: string;
  @Column("text") reason!: string;
}

export const tradingEntities = [
  TradingRules,
  SaleListing,
  SaleBid,
  SaleWatch,
  NoteDemand,
  DemandJoin,
  DemandClaim,
  SalePurchase,
  WalletMovement,
  WalletOrder,
  TradingAccount,
  WalletWithdrawal,
  TradingNotice,
  ListingReport,
];

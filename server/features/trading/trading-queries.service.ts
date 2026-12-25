import { Injectable, NotFoundException } from "@nestjs/common";
import { In, MoreThan } from "typeorm";
import { ConsultationSlot } from "../tutoring/tutoring.model";
import { Account } from "../accounts/accounts.model";
import {
  DemandClaim,
  DemandJoin,
  ListingReport,
  NoteDemand,
  SaleBid,
  SaleListing,
  SalePurchase,
  SaleWatch,
  TradingAccount,
  TradingNotice,
  TradingRules,
  WalletMovement,
  WalletOrder,
  WalletWithdrawal,
} from "./trading.model";
import { available, sandbox, TradingStore } from "./trading.store";
import { DemandService } from "./demand.service";
import { str } from "../../shared/fields";

const minute = 60000;

@Injectable()
export class TradingQueries {
  constructor(
    private readonly store: TradingStore,
    private readonly demand: DemandService,
  ) {}

  private cards() {
    return this.store.db
      .getRepository(SaleListing)
      .createQueryBuilder("item")
      .innerJoin(Account, "seller", "seller.id = item.seller")
      .leftJoin(TradingAccount, "profile", "profile.id = item.seller")
      .addSelect("seller.name", "sellerName")
      .addSelect(
        (query) =>
          query
            .select("AVG(rating.rating)")
            .from(SalePurchase, "rating")
            .where(
              "rating.seller = item.seller AND rating.status = 'released' AND rating.kind = 'notes'",
            ),
        "sellerRating",
      )
      .addSelect(
        (query) =>
          query
            .select("COUNT(*)")
            .from(SalePurchase, "sale")
            .where(
              "sale.seller = item.seller AND sale.status = 'released' AND sale.kind = 'notes'",
            ),
        "sellerSales",
      );
  }

  private card(item: SaleListing, row: Record<string, unknown>) {
    const {
      id,
      requestId,
      title,
      course,
      topic,
      description,
      base,
      buyNow,
      increment,
      thumbnail,
      price,
      bidCount,
      created,
      ends,
    } = item;
    const sellerRating =
      row.sellerRating === null ? null : Number(row.sellerRating);
    return {
      id,
      requestId,
      title,
      course,
      topic,
      description,
      base,
      buyNow,
      increment,
      thumbnail,
      price: bidCount ? price : base,
      minimum: bidCount ? price + increment : base,
      bidCount,
      created,
      ends,
      seller: String(row.sellerName),
      sellerRating,
      verified: Number(row.sellerSales) >= 3 && (sellerRating ?? 0) >= 4,
    };
  }

  async market(account: string, filters: Record<string, unknown>) {
    const query = this.cards()
      .where("item.status = 'live' AND item.ends > :now", { now: new Date() })
      .andWhere("COALESCE(profile.suspended,0) = 0");
    const q = str(filters.q, 120, false),
      course = str(filters.course, 60, false),
      topic = str(filters.topic, 90, false);
    if (q)
      query.andWhere(
        "(LOCATE(:q,item.title) > 0 OR LOCATE(:q,item.description) > 0 OR LOCATE(:q,item.course) > 0 OR LOCATE(:q,item.topic) > 0)",
        { q },
      );
    if (course) query.andWhere("LOCATE(:course,item.course) > 0", { course });
    if (topic) query.andWhere("LOCATE(:topic,item.topic) > 0", { topic });
    const current =
      "CASE WHEN item.bidCount > 0 THEN item.price ELSE item.base END";
    query.addSelect(current, "currentPrice");
    for (const [key, op] of [
      ["min", ">="],
      ["max", "<="],
    ] as const) {
      const value = Number(filters[key]);
      if (
        typeof filters[key] === "string" &&
        filters[key] &&
        Number.isSafeInteger(value) &&
        value >= 0
      )
        query.andWhere("(" + current + ") " + op + " :" + key, {
          [key]: value,
        });
    }
    const rating = Number(filters.rating);
    if (rating > 0 && rating <= 5)
      query.andWhere(
        "(SELECT AVG(quality.rating) FROM sale_purchase quality WHERE quality.seller = item.seller AND quality.status = 'released') >= :rating",
        { rating },
      );
    if (filters.soon === "true")
      query.andWhere("item.ends <= :soon", {
        soon: new Date(Date.now() + 24 * 60 * minute),
      });
    if (filters.watch === "true")
      query.innerJoin(
        SaleWatch,
        "watch",
        "watch.listing = item.id AND watch.account = :account",
        { account },
      );
    const order =
      filters.sort === "highest"
        ? "currentPrice"
        : filters.sort === "newest"
          ? "item.created"
          : filters.sort === "popular"
            ? "item.bidCount"
            : "item.ends";
    const { entities, raw } = await query
      .orderBy(order, order === "item.ends" ? "ASC" : "DESC")
      .addOrderBy("item.id", "ASC")
      .limit(80)
      .getRawAndEntities();
    return entities.map((item, index) => this.card(item, raw[index]));
  }

  async detail(account: string, id: string) {
    const {
      entities: [item],
      raw: [row],
    } = await this.cards()
      .addSelect("item.preview")
      .where(
        "item.id = :id AND item.hidden = 0 AND item.status IN ('live','sold','expired') AND COALESCE(profile.suspended,0) = 0",
        { id },
      )
      .getRawAndEntities();
    if (!item) throw new NotFoundException("Listing not found.");
    const manager = this.store.db.manager;
    const bids = await manager
      .getRepository(SaleBid)
      .createQueryBuilder("bid")
      .innerJoin(Account, "bidder", "bidder.id = bid.bidder")
      .select([
        "bid.amount AS amount",
        "bid.created AS created",
        "bid.automatic AS automatic",
      ])
      .addSelect("bidder.name", "name")
      .where("bid.listing = :id", { id })
      .orderBy("bid.id", "DESC")
      .limit(40)
      .getRawMany();
    const watching = await manager.existsBy(SaleWatch, {
      listing: id,
      account,
    });
    const rules = await manager.findOneBy(TradingRules, { id: "default" });
    const canBidOnRequest =
      !item.requestId ||
      rules?.joinersOnly === false ||
      (await manager.existsBy(DemandJoin, {
        requestId: item.requestId,
        account,
      }));
    const reviews = await manager.find(SalePurchase, {
      select: ["rating", "review", "created"],
      where: {
        seller: item.seller,
        status: "released",
        kind: "notes",
        rating: MoreThan(0),
      },
      order: { created: "DESC" },
      take: 10,
    });
    return {
      ...this.card(item, row),
      preview: item.preview,
      own: item.seller === account,
      watching,
      leading: item.leader === account,
      canBidOnRequest,
      status: item.status,
      bids: bids.map(({ name, ...bid }) => ({
        ...bid,
        bidder: (Array.from(name)[0] || "S") + "•••",
      })),
      reviews,
    };
  }

  async sales(account: string) {
    const manager = this.store.db.manager;
    const listings = await manager.find(SaleListing, {
      where: { seller: account },
      order: { created: "DESC" },
      take: 100,
    });
    const orders = await manager.find(SalePurchase, {
      where: { seller: account },
      order: { created: "DESC" },
      take: 100,
    });
    const totals = await manager
      .getRepository(SalePurchase)
      .createQueryBuilder("sale")
      .select(
        "COALESCE(SUM(CASE WHEN sale.status = 'released' THEN sale.amount - sale.refunded ELSE 0 END),0)",
        "sales",
      )
      .addSelect("COALESCE(SUM(sale.commission),0)", "commission")
      .addSelect(
        "COALESCE(SUM(CASE WHEN sale.status IN ('escrow','disputed') THEN sale.amount ELSE 0 END),0)",
        "escrow",
      )
      .where("sale.seller = :account", { account })
      .getRawOne();
    return {
      listings: listings.map(({ leader, leaderCap, ...item }) => item),
      orders: orders.map(({ buyer, seller, ...order }) => order),
      totals: {
        sales: Number(totals.sales),
        commission: Number(totals.commission),
        escrow: Number(totals.escrow),
        available: await this.store.balance(manager, available(account)),
      },
    };
  }

  async purchases(account: string) {
    const manager = this.store.db.manager;
    const orders = await manager.find(SalePurchase, {
      where: { buyer: account, kind: "notes" },
      order: { created: "DESC" },
      take: 100,
    });
    const items = await manager.find(SaleListing, {
      select: ["id", "title", "course", "topic"],
      where: { id: In(orders.map((order) => order.listing)) },
    });
    const byId = new Map(items.map((item) => [item.id, item]));
    return orders.map(({ buyer, seller, ...order }) => ({
      ...order,
      item: byId.get(order.listing),
    }));
  }

  async requests(account: string, kind: string) {
    const manager = this.store.db.manager;
    const joins = await manager.findBy(DemandJoin, { account });
    const claims = await manager.findBy(DemandClaim, { seller: account });
    const joined = new Set(joins.map((join) => join.requestId)),
      claimed = new Set(claims.map((claim) => claim.requestId));
    const requests = await manager.find(NoteDemand, {
      where:
        kind === "mine"
          ? { id: In([...new Set([...joined, ...claimed])]) }
          : {
              status: In(
                kind === "board"
                  ? ["collecting", "threshold", "bidding"]
                  : ["collecting", "threshold", "bidding", "fulfilled"],
              ),
            },
      order: { created: "DESC" },
      take: 100,
    });
    const listings = await manager.find(SaleListing, {
      select: ["id", "requestId", "title"],
      where: {
        requestId: In(requests.map((item) => item.id)),
        status: "live",
        ends: MoreThan(new Date()),
      },
    });
    const enriched = await Promise.all(
      requests.map(async ({ creator, ...request }) => ({
        ...request,
        ...(await this.demand.stats(manager, request.id)),
        own: creator === account,
        joined: joined.has(request.id),
        claimed: claimed.has(request.id),
        listings: listings
          .filter((item) => item.requestId === request.id)
          .map(({ id, title }) => ({ id, title })),
      })),
    );
    return kind === "board"
      ? enriched.filter(
          (item) =>
            item.count >= Math.ceil(item.threshold * 0.7) || item.claimed,
        )
      : enriched;
  }

  async wallet(account: string) {
    const manager = this.store.db.manager;
    const accountKey = available(account);
    const moves = await manager.find(WalletMovement, {
      where: [{ debit: accountKey }, { credit: accountKey }],
      order: { created: "DESC" },
      take: 100,
    });
    const orders = await manager.find(WalletOrder, {
      where: { account },
      order: { created: "DESC" },
      take: 50,
    });
    const withdrawals = await manager.find(WalletWithdrawal, {
      where: { account },
      order: { created: "DESC" },
      take: 50,
    });
    const holds = await manager
      .getRepository(SaleListing)
      .createQueryBuilder("holding")
      .select("COALESCE(SUM(holding.leaderCap),0)", "amount")
      .where("holding.leader = :account AND holding.status = 'live'", {
        account,
      })
      .getRawOne();
    const escrowed = await manager
      .getRepository(SalePurchase)
      .createQueryBuilder("purchase")
      .select("COALESCE(SUM(purchase.amount),0)", "amount")
      .where(
        "purchase.buyer = :account AND purchase.status IN ('escrow','disputed')",
        { account },
      )
      .getRawOne();
    const lockedWithdrawals = await manager
      .getRepository(WalletWithdrawal)
      .createQueryBuilder("item")
      .select("COALESCE(SUM(item.amount),0)", "amount")
      .where(
        "item.account = :account AND item.status IN ('requested','approved')",
        { account },
      )
      .getRawOne();
    const profile = await manager.findOneBy(TradingAccount, { id: account });
    const rules = await manager.findOneBy(TradingRules, { id: "default" });
    const sessions = await manager.find(SalePurchase, {
      where: [
        { kind: "consultation", buyer: account },
        { kind: "consultation", seller: account },
      ],
      order: { created: "DESC" },
      take: 100,
    });
    const slots = await manager.findBy(ConsultationSlot, {
      id: In(sessions.map((item) => item.listing)),
    });
    const sessionTitles = new Map(slots.map((slot) => [slot.id, slot]));
    const earnings = await manager
      .getRepository(SalePurchase)
      .createQueryBuilder("item")
      .select(
        "COALESCE(SUM(CASE WHEN item.status = 'released' THEN item.amount-item.refunded ELSE 0 END),0)",
        "sales",
      )
      .addSelect("COALESCE(SUM(item.commission),0)", "commission")
      .addSelect(
        "COALESCE(SUM(CASE WHEN item.status IN ('escrow','disputed') THEN item.amount ELSE 0 END),0)",
        "pending",
      )
      .where("item.seller=:account", { account })
      .getRawOne();
    return {
      sandbox: sandbox(),
      available: await this.store.balance(manager, accountKey),
      held: Number(holds.amount),
      escrow: Number(escrowed.amount),
      pendingWithdrawal: Number(lockedWithdrawals.amount),
      minTopUp: rules?.minTopUp ?? 1000,
      minWithdrawal: rules?.minWithdrawal ?? 5000,
      methodLabel: profile?.methodLabel,
      earnings: {
        sales: Number(earnings.sales),
        commission: Number(earnings.commission),
        pending: Number(earnings.pending),
      },
      consultations: sessions.map(
        ({
          listing,
          buyer,
          amount,
          commission,
          refunded,
          status,
          releaseAt,
        }) => ({
          listing,
          own: buyer === account,
          amount,
          commission,
          refunded,
          status,
          releaseAt,
          sessionEnds: sessionTitles.get(listing)?.ends,
          title: sessionTitles.get(listing)?.topic ?? "Consultation",
        }),
      ),
      movements: moves.map(
        ({ id, kind, amount, credit, created, reference }) => ({
          id,
          kind,
          amount: credit === accountKey ? amount : -amount,
          created,
          reference,
        }),
      ),
      orders: orders.map(
        ({
          id,
          listing,
          consultation,
          amount,
          status,
          gateway,
          created,
          expires,
          checkoutUrl,
          providerTransaction,
        }) => ({
          id,
          listing,
          consultation,
          amount,
          status,
          gateway,
          created,
          expires,
          checkoutUrl: status === "pending" ? checkoutUrl : null,
          providerTransaction,
        }),
      ),
      withdrawals: withdrawals.map(({ account: _, ...item }) => item),
    };
  }

  async moderation(filters: Record<string, unknown>) {
    const manager = this.store.db.manager;
    const query = manager
      .getRepository(WalletOrder)
      .createQueryBuilder("payment")
      .leftJoin(Account, "payer", "payer.id = payment.account")
      .select([
        "payment.id AS id",
        "payment.account AS account",
        "payment.amount AS amount",
        "payment.gateway AS gateway",
        "payment.status AS status",
        "payment.created AS created",
        "payment.providerTransaction AS transaction",
        "payment.gatewayIssue AS gatewayIssue",
        "payer.name AS payer",
      ]);
    for (const key of ["account", "status", "gateway"] as const) {
      const value = str(filters[key], 60, false);
      if (value)
        query.andWhere("payment." + key + " = :" + key, { [key]: value });
    }
    for (const [key, op] of [
      ["from", ">="],
      ["to", "<"],
    ] as const) {
      if (typeof filters[key] === "string") {
        const date = new Date(String(filters[key]) + "T00:00:00Z");
        if (!Number.isNaN(date.getTime())) {
          if (key === "to") date.setUTCDate(date.getUTCDate() + 1);
          query.andWhere("payment.created " + op + " :" + key, { [key]: date });
        }
      }
    }
    const totals = await manager
      .getRepository(SalePurchase)
      .createQueryBuilder("sale")
      .select("COALESCE(SUM(sale.amount),0)", "volume")
      .addSelect("COALESCE(SUM(sale.commission),0)", "commission")
      .addSelect("COALESCE(SUM(sale.refunded),0)", "refunds")
      .getRawOne();
    const pending = await manager
      .getRepository(WalletWithdrawal)
      .createQueryBuilder("item")
      .select("COALESCE(SUM(item.amount),0)", "amount")
      .where("item.status IN ('requested','approved')")
      .getRawOne();
    const moderationListings = manager
      .getRepository(SaleListing)
      .createQueryBuilder("item")
      .where(
        "item.status IN ('pending','live') OR EXISTS (SELECT 1 FROM listing_report report WHERE report.listing = item.id)",
      )
      .select([
        "item.id",
        "item.seller",
        "item.title",
        "item.course",
        "item.status",
        "item.approved",
        "item.hidden",
        "item.requestId",
        "item.description",
        "item.filename",
      ])
      .orderBy("item.created", "DESC")
      .take(150);
    return {
      rules: await manager.findOneBy(TradingRules, { id: "default" }),
      sandbox: sandbox(),
      listings: await moderationListings.getMany(),
      orders: await query
        .orderBy("payment.created", "DESC")
        .limit(100)
        .getRawMany(),
      reports: await manager.find(ListingReport, { take: 100 }),
      disputes: await manager.findBy(SalePurchase, { status: "disputed" }),
      withdrawals: await manager.find(WalletWithdrawal, {
        order: { created: "DESC" },
        take: 100,
      }),
      revenue: {
        volume: Number(totals.volume),
        commission: Number(totals.commission),
        refunds: Number(totals.refunds),
        pending: Number(pending.amount),
      },
    };
  }

  async requestModeration() {
    const manager = this.store.db.manager;
    const rows = await manager.find(NoteDemand, {
      order: { created: "DESC" },
      take: 100,
    });
    const analytics = await manager
      .getRepository(NoteDemand)
      .createQueryBuilder("req")
      .select("COUNT(*)", "count")
      .addSelect(
        "SUM(CASE WHEN req.status = 'fulfilled' THEN 1 ELSE 0 END)",
        "fulfilled",
      )
      .addSelect(
        "AVG(TIMESTAMPDIFF(MINUTE,req.created,req.reached))",
        "averageMinutes",
      )
      .where("req.status != 'removed'")
      .getRawOne();
    const popular = await manager
      .getRepository(NoteDemand)
      .createQueryBuilder("req")
      .innerJoin(DemandJoin, "member", "member.requestId = req.id")
      .select("req.course", "course")
      .addSelect("req.topic", "topic")
      .addSelect("COUNT(*)", "members")
      .where("req.status != 'removed'")
      .groupBy("req.course,req.topic")
      .orderBy("members", "DESC")
      .limit(8)
      .getRawMany();
    return {
      requests: await Promise.all(
        rows.map(async (row) => ({
          ...row,
          ...(await this.demand.stats(manager, row.id)),
        })),
      ),
      analytics: {
        count: Number(analytics.count),
        fulfilled: Number(analytics.fulfilled),
        averageMinutes:
          analytics.averageMinutes === null
            ? null
            : Number(analytics.averageMinutes),
        popular,
      },
      rules: await manager.findOneBy(TradingRules, { id: "default" }),
    };
  }

  async reviewFile(id: string) {
    const listing = await this.store.db
      .getRepository(SaleListing)
      .createQueryBuilder("item")
      .select(["item.id", "item.pdf", "item.filename"])
      .where("item.id = :id", { id })
      .getOne();
    if (!listing) throw new NotFoundException();
    return { file: listing.pdf, filename: listing.filename };
  }

  async notices(account: string) {
    return this.store.db.manager.find(TradingNotice, {
      where: { account },
      order: { id: "DESC" },
      take: 30,
    });
  }

  async readNotices(account: string) {
    await this.store.db.manager.update(
      TradingNotice,
      { account, read: false },
      { read: true },
    );
    return { ok: true };
  }
}

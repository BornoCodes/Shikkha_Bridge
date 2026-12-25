import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { EntityManager, In, LessThanOrEqual } from "typeorm";
import { Account } from "../accounts/accounts.model";
import { ConsultationSlot } from "../tutoring/tutoring.model";
import { str } from "../../shared/fields";
import { attachment, integer, money, optionalMoney } from "./trading-input";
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
  TradingRules,
} from "./trading.model";
import { available, escrow, held, TradingStore } from "./trading.store";

const minute = 60000;
const hour = 60 * minute;
const activePurchase = ["escrow", "released", "disputed"] as const;

@Injectable()
export class SalesService {
  constructor(private readonly store: TradingStore) {}

  async sellerEligible(manager: EntityManager, seller: string) {
    if (await this.isSellerSuspended(manager, seller))
      throw new ForbiddenException("Selling is suspended for this account.");
  }

  async isSellerSuspended(manager: EntityManager, seller: string) {
    return manager.existsBy(TradingAccount, { id: seller, suspended: true });
  }

  private async requireListing(manager: EntityManager, id: string) {
    const item = await manager.getRepository(SaleListing).findOneBy({ id });
    if (!item) throw new NotFoundException("Listing not found.");
    return item;
  }

  private async update(
    manager: EntityManager,
    item: SaleListing,
    update: Partial<SaleListing>,
  ) {
    await manager.getRepository(SaleListing).update(item.id, update);
    Object.assign(item, update);
  }

  async publish(seller: string, input: Record<string, unknown>) {
    const base = money(input.base, "Starting price");
    const reserve = optionalMoney(input.reserve, "Reserve");
    const buyNow = optionalMoney(input.buyNow, "Buy Now price");
    const duration = integer(input.duration, 24, 168, "Auction hours");
    if (![24, 48, 168].includes(duration))
      throw new BadRequestException("Choose a listed duration.");
    if (
      (reserve !== null && reserve < base) ||
      (buyNow !== null && buyNow < (reserve ?? base))
    )
      throw new BadRequestException(
        "The starting price, reserve, and Buy Now price must increase in that order.",
      );

    const requestId = str(input.requestId, 36, false) || null;
    const values = {
      seller,
      requestId,
      base,
      reserve,
      buyNow,
      duration,
      title: str(input.title, 120),
      course: str(input.course, 60),
      topic: str(input.topic, 90),
      description: str(input.description, 3000),
      pdf: attachment(input.pdf, "application/pdf", 750000)!,
      filename: str(input.filename, 120).replace(/[^\p{L}\p{N}._ -]/gu, "_"),
      preview: attachment(input.preview, "application/pdf", 170000, true),
      thumbnail: attachment(
        input.thumbnail,
        "image/png|image/jpeg",
        45000,
        true,
      ),
      created: new Date(),
    };
    return this.store.change(async (manager, rules) => {
      await this.sellerEligible(manager, seller);
      const increment = money(
        input.increment,
        "Bid increment",
        rules.increment,
      );
      const repo = manager.getRepository(SaleListing);
      if (requestId) {
        const request = await manager
          .getRepository(NoteDemand)
          .findOneBy({ id: requestId });
        if (
          !request ||
          request.status !== "threshold" ||
          request.deadline.getTime() <= Date.now()
        )
          throw new ConflictException("The submission window is closed.");
        if (
          !(await manager
            .getRepository(DemandClaim)
            .existsBy({ requestId, seller }))
        )
          throw new ForbiddenException(
            "Claim the request before submitting notes.",
          );
        if (
          await repo.existsBy({
            requestId,
            seller,
            status: In(["pending", "live", "sold", "draft"]),
          })
        )
          throw new ConflictException(
            "You already have a submission for this request.",
          );
        values.course = request.course;
        values.topic = request.topic;
      }
      const saved = await repo.save(
        repo.create({
          ...values,
          increment,
          status: input.draft === true ? "draft" : "pending",
        }),
      );
      if (requestId && saved.status === "pending")
        await this.notifyJoiners(
          manager,
          requestId,
          "Notes were submitted for your request.",
        );
      return { id: saved.id };
    });
  }

  async submit(seller: string, id: string) {
    return this.store.change(async (manager) => {
      const item = await this.requireListing(manager, id);
      await this.sellerEligible(manager, seller);
      if (item.seller !== seller) throw new ForbiddenException();
      if (item.status !== "draft")
        throw new ConflictException("Only a draft can be submitted.");
      if (item.requestId) {
        const request = await manager
          .getRepository(NoteDemand)
          .findOneBy({ id: item.requestId });
        if (
          request?.status !== "threshold" ||
          request.deadline.getTime() <= Date.now()
        )
          throw new ConflictException("The submission window is closed.");
        await this.notifyJoiners(
          manager,
          item.requestId,
          "Notes were submitted for your request.",
        );
      }
      await this.update(manager, item, { status: "pending" });
      return { ok: true };
    });
  }

  async notifyJoiners(manager: EntityManager, id: string, message: string) {
    const joiners = await manager
      .getRepository(DemandJoin)
      .findBy({ requestId: id });
    for (const joiner of joiners)
      await this.store.notify(manager, joiner.account, "requests", message);
  }

  async approve(id: string) {
    return this.store.change(async (manager) => {
      const item = await this.requireListing(manager, id);
      if (item.status !== "pending")
        throw new ConflictException(
          "This listing is no longer awaiting review.",
        );
      await this.sellerEligible(manager, item.seller);
      if (item.requestId) {
        const request = await manager
          .getRepository(NoteDemand)
          .findOneBy({ id: item.requestId });
        if (request?.status !== "threshold")
          throw new ConflictException(
            "The request is no longer accepting submissions.",
          );
        await this.update(manager, item, { approved: true });
      } else await this.open(manager, item, item.base);
      await this.store.notify(
        manager,
        item.seller,
        "trade",
        "Listing approved: " + item.title,
      );
      return { ok: true };
    });
  }

  async open(manager: EntityManager, item: SaleListing, base: number) {
    const maximumBase = item.reserve ?? item.buyNow;
    await this.update(manager, item, {
      approved: true,
      status: "live",
      base: maximumBase ? Math.min(base, maximumBase) : base,
      ends: new Date(Date.now() + item.duration * hour),
    });
  }

  async cancel(actor: string, id: string, admin = false) {
    return this.store.change(async (manager) => {
      const item = await this.requireListing(manager, id);
      if (!admin && item.seller !== actor) throw new ForbiddenException();
      if (admin && ["sold", "expired"].includes(item.status)) {
        await this.update(manager, item, { hidden: true });
        await this.store.notify(
          manager,
          item.seller,
          "trade",
          "Listing removed: " + item.title,
        );
        return { ok: true };
      }
      if (
        !admin &&
        (item.bidCount > 0 ||
          (item.ends && item.ends.getTime() - Date.now() < hour))
      )
        throw new ConflictException(
          "Cancel before the first bid and outside the final hour.",
        );
      await this.cancelListing(manager, item, admin);
      return { ok: true };
    });
  }

  async cancelListing(
    manager: EntityManager,
    item: SaleListing,
    admin: boolean,
  ) {
    if (!["draft", "pending", "live"].includes(item.status))
      throw new ConflictException("This listing has already closed.");
    await this.releaseLead(manager, item);
    if (admin && item.leader)
      await this.store.notify(
        manager,
        item.leader,
        "trade",
        "A moderator removed " + item.title + ". Your hold was released.",
      );
    await this.update(manager, item, {
      status: "cancelled",
      leader: null,
      leaderCap: 0,
    });
    if (admin)
      await this.store.notify(
        manager,
        item.seller,
        "trade",
        "Listing removed: " + item.title,
      );
  }

  async relist(seller: string, id: string) {
    return this.store.change(async (manager) => {
      const repo = manager.getRepository(SaleListing);
      const item = await repo
        .createQueryBuilder("item")
        .addSelect(["item.pdf", "item.preview"])
        .where("item.id = :id", { id })
        .getOne();
      if (!item) throw new NotFoundException();
      if (item.seller !== seller) throw new ForbiddenException();
      await this.sellerEligible(manager, seller);
      if (item.status !== "expired")
        throw new ConflictException("Only expired listings can be relisted.");
      const listing = await repo.save(
        repo.create({
          seller,
          requestId: null,
          title: item.title,
          course: item.course,
          topic: item.topic,
          description: item.description,
          pdf: item.pdf,
          filename: item.filename,
          preview: item.preview,
          thumbnail: item.thumbnail,
          base: item.base,
          reserve: item.reserve,
          buyNow: item.buyNow,
          increment: item.increment,
          duration: item.duration,
          status: "pending",
          created: new Date(),
        }),
      );
      return { id: listing.id };
    });
  }

  private async buyerEligible(
    manager: EntityManager,
    rules: TradingRules,
    item: SaleListing,
    account: string,
  ) {
    if (
      item.status !== "live" ||
      !item.ends ||
      item.ends.getTime() <= Date.now()
    )
      throw new ConflictException("This auction has closed.");
    if (item.seller === account)
      throw new ForbiddenException("You cannot buy your own notes.");
    await this.sellerEligible(manager, item.seller);
    if (
      item.requestId &&
      rules.joinersOnly &&
      !(await manager
        .getRepository(DemandJoin)
        .existsBy({ requestId: item.requestId, account }))
    )
      throw new ForbiddenException("Join this notes request before bidding.");
  }

  async bid(id: string, account: string, input: Record<string, unknown>) {
    const amount = money(input.amount, "Bid");
    const cap = optionalMoney(input.maximum, "Maximum bid") ?? amount;
    if (cap < amount)
      throw new BadRequestException("The maximum must cover your bid.");
    return this.store.change(async (manager, rules) => {
      const item = await this.requireListing(manager, id);
      await this.buyerEligible(manager, rules, item, account);
      const minimum = item.bidCount ? item.price + item.increment : item.base;
      if (amount < minimum || (item.buyNow && cap > item.buyNow))
        throw new BadRequestException(
          "Enter a bid of at least ৳" +
            (minimum / 100).toFixed(2) +
            (item.buyNow ? " and a maximum within the Buy Now price." : "."),
        );
      const ownHold = item.leader === account ? item.leaderCap : 0;
      if (
        (await this.store.balance(manager, available(account))) + ownHold <
        cap
      )
        throw new ConflictException(
          "Your available wallet balance cannot cover this bid.",
        );
      const oldLeader = item.leader;
      const oldCap = item.leaderCap;
      const winner =
        oldLeader && oldLeader !== account && oldCap >= cap
          ? oldLeader
          : account;
      const maximum = winner === oldLeader && winner !== account ? oldCap : cap;
      let price =
        oldLeader && oldLeader !== account
          ? Math.min(
              maximum,
              Math.max(
                amount,
                (winner === account ? oldCap : cap) + item.increment,
              ),
            )
          : amount;
      if (item.reserve && maximum >= item.reserve)
        price = Math.max(price, item.reserve);
      if (oldLeader !== winner || oldCap !== maximum) {
        await this.releaseLead(manager, item);
        await this.store.transfer(
          manager,
          available(winner),
          held(id),
          maximum,
          "bid hold",
          id,
        );
      }
      const now = new Date();
      const bids = manager.getRepository(SaleBid);
      await bids.insert({ listing: id, bidder: account, amount, created: now });
      const automatic = winner !== account || price !== amount;
      if (automatic)
        await bids.insert({
          listing: id,
          bidder: winner,
          amount: price,
          created: now,
          automatic: true,
        });
      const ends = item.ends!;
      await this.update(manager, item, {
        price,
        leader: winner,
        leaderCap: maximum,
        bidCount: item.bidCount + 1 + Number(automatic),
        ends:
          ends.getTime() - now.getTime() <= 2 * minute
            ? new Date(ends.getTime() + 2 * minute)
            : ends,
      });
      if (oldLeader && oldLeader !== winner)
        await this.store.notify(
          manager,
          oldLeader,
          "trade",
          "You were outbid on " + item.title + ". Your hold was released.",
        );
      if (winner !== account)
        await this.store.notify(
          manager,
          account,
          "trade",
          "An automatic bid outbid you on " + item.title + ".",
        );
      return { price, leading: winner === account, ends: item.ends };
    });
  }

  private async releaseLead(manager: EntityManager, item: SaleListing) {
    if (item.leader && item.leaderCap)
      await this.store.transfer(
        manager,
        held(item.id),
        available(item.leader),
        item.leaderCap,
        "bid release",
        item.id,
      );
  }

  async buy(id: string, account: string) {
    return this.store.change(async (manager, rules) => {
      const item = await this.requireListing(manager, id);
      await this.buyerEligible(manager, rules, item, account);
      if (!item.buyNow) throw new ConflictException("Buy Now is unavailable.");
      await this.buyAtPrice(manager, rules, item, account);
      return { ok: true };
    });
  }

  async checkoutPrice(
    manager: EntityManager,
    rules: TradingRules,
    id: string,
    account: string,
  ) {
    const item = await this.requireListing(manager, id);
    await this.buyerEligible(manager, rules, item, account);
    if (!item.buyNow) throw new ConflictException("Buy Now is unavailable.");
    return item.buyNow;
  }

  async fulfillCheckout(
    manager: EntityManager,
    rules: TradingRules,
    id: string,
    account: string,
    amount: number,
  ) {
    const item = await this.requireListing(manager, id);
    if (
      item.buyNow !== amount ||
      item.status !== "live" ||
      !item.ends ||
      item.ends.getTime() <= Date.now()
    )
      return false;
    try {
      await this.buyerEligible(manager, rules, item, account);
    } catch (error) {
      if (
        error instanceof ConflictException ||
        error instanceof ForbiddenException
      )
        return false;
      throw error;
    }
    await this.buyAtPrice(manager, rules, item, account);
    return true;
  }

  private async openPaidSlot(manager: EntityManager, id: string) {
    const slot = await manager.findOneBy(ConsultationSlot, { id });
    if (
      !slot ||
      slot.student ||
      slot.starts <= new Date() ||
      !slot.price ||
      !(await manager.existsBy(Account, {
        id: slot.tutor,
        role: "teacher",
        approved: true,
      }))
    )
      throw new ConflictException(
        "This paid consultation is no longer available.",
      );
    return slot;
  }

  async consultationPrice(manager: EntityManager, id: string) {
    return (await this.openPaidSlot(manager, id)).price;
  }

  async bookConsultation(buyer: string, id: string) {
    return this.store.change(async (manager, rules) => {
      const slot = await this.openPaidSlot(manager, id);
      if (
        !(await this.fulfillConsultation(manager, rules, id, buyer, slot.price))
      )
        throw new ConflictException(
          "This paid consultation is no longer available.",
        );
      return { ok: true };
    });
  }

  async fulfillConsultation(
    manager: EntityManager,
    rules: TradingRules,
    id: string,
    buyer: string,
    amount: number,
  ) {
    let slot: ConsultationSlot;
    try {
      slot = await this.openPaidSlot(manager, id);
    } catch (error) {
      if (error instanceof ConflictException) return false;
      throw error;
    }
    if (slot.price !== amount || slot.tutor === buyer) return false;
    const booked = await manager
      .createQueryBuilder()
      .update(ConsultationSlot)
      .set({ student: buyer })
      .where(
        "id = :id AND price = :amount AND student IS NULL AND starts > UTC_TIMESTAMP(3)",
        { id, amount },
      )
      .execute();
    if (!booked.affected) return false;
    await this.store.transfer(
      manager,
      available(buyer),
      escrow(id),
      amount,
      "consultation purchase",
      id,
    );
    await manager.insert(SalePurchase, {
      listing: id,
      kind: "consultation",
      buyer,
      seller: slot.tutor,
      amount,
      commissionBps: rules.commissionBps,
      status: "escrow",
      created: new Date(),
      releaseAt: new Date(slot.ends.getTime() + rules.reviewHours * hour),
    });
    await this.store.notify(
      manager,
      buyer,
      "wallet",
      "Booked " + slot.topic + ". Open Tutor Chat to contact your tutor.",
    );
    await this.store.notify(
      manager,
      slot.tutor,
      "wallet",
      "A student booked " + slot.topic + ". The payment is in escrow.",
    );
    return true;
  }

  private async buyAtPrice(
    manager: EntityManager,
    rules: TradingRules,
    item: SaleListing,
    buyer: string,
  ) {
    await this.releaseLead(manager, item);
    const price = item.buyNow!;
    await this.store.transfer(
      manager,
      available(buyer),
      escrow(item.id),
      price,
      "purchase",
      item.id,
    );
    await this.purchase(manager, rules, item, buyer, price);
  }

  private async purchase(
    manager: EntityManager,
    rules: TradingRules,
    item: SaleListing,
    buyer: string,
    amount: number,
  ) {
    if (item.leader && item.leader !== buyer)
      await this.store.notify(
        manager,
        item.leader,
        "trade",
        "Buy Now closed " + item.title + ". Your hold was released.",
      );
    await this.update(manager, item, {
      status: "sold",
      price: amount,
      leader: buyer,
      leaderCap: 0,
    });
    await manager.getRepository(SalePurchase).insert({
      listing: item.id,
      buyer,
      seller: item.seller,
      amount,
      commissionBps: rules.commissionBps,
      status: "escrow",
      created: new Date(),
      releaseAt: new Date(Date.now() + rules.reviewHours * hour),
    });
    if (item.requestId) {
      await manager
        .getRepository(NoteDemand)
        .update({ id: item.requestId }, { status: "fulfilled" });
      await this.notifyJoiners(
        manager,
        item.requestId,
        "A notes auction for your request ended with a sale.",
      );
    }
    await this.store.notify(
      manager,
      buyer,
      "purchases",
      "You won " + item.title + ". Your PDF is ready to download.",
    );
    await this.store.notify(
      manager,
      item.seller,
      "trade",
      "Sold " + item.title + ". Funds are in escrow for buyer review.",
    );
  }

  async expire(manager: EntityManager, rules: TradingRules, now: Date) {
    const ended = await manager
      .getRepository(SaleListing)
      .find({
        where: { status: "live", ends: LessThanOrEqual(now) },
        take: 40,
      });
    for (const item of ended) {
      if (
        item.leader &&
        item.price >= (item.reserve ?? item.base) &&
        !(await this.isSellerSuspended(manager, item.seller))
      ) {
        const buyer = item.leader;
        await this.store.transfer(
          manager,
          held(item.id),
          escrow(item.id),
          item.price,
          "auction purchase",
          item.id,
        );
        await this.store.transfer(
          manager,
          held(item.id),
          available(buyer),
          item.leaderCap - item.price,
          "bid release",
          item.id,
        );
        await this.purchase(manager, rules, item, buyer, item.price);
      } else {
        await this.releaseLead(manager, item);
        await this.update(manager, item, {
          status: "expired",
          leader: null,
          leaderCap: 0,
        });
        await this.store.notify(
          manager,
          item.seller,
          "trade",
          "Auction expired without a sale: " + item.title,
        );
        if (item.requestId)
          await this.notifyJoiners(
            manager,
            item.requestId,
            "A notes auction for your request ended without a sale.",
          );
      }
    }
    const watching = await manager
      .getRepository(SaleWatch)
      .createQueryBuilder("watch")
      .innerJoin(SaleListing, "listing", "listing.id = watch.listing")
      .where(
        "listing.status = 'live' AND listing.ends > :now AND listing.ends <= :soon AND (watch.remindedFor IS NULL OR watch.remindedFor != listing.ends)",
        { now, soon: new Date(now.getTime() + 15 * minute) },
      )
      .take(50)
      .getMany();
    for (const watch of watching) {
      const item = await this.requireListing(manager, watch.listing);
      await manager
        .getRepository(SaleWatch)
        .update(
          { listing: watch.listing, account: watch.account },
          { remindedFor: item.ends },
        );
      await this.store.notify(
        manager,
        watch.account,
        "trade",
        item.title + " is ending soon.",
      );
    }
    const releases = await manager
      .getRepository(SalePurchase)
      .find({
        where: { status: "escrow", releaseAt: LessThanOrEqual(now) },
        take: 40,
      });
    for (const order of releases) await this.settle(manager, order, 0);
  }

  async finishPurchase(
    id: string,
    buyer: string,
    action: string,
    input: Record<string, unknown>,
  ) {
    return this.store.change(async (manager) => {
      const repo = manager.getRepository(SalePurchase);
      const order = await repo.findOneBy({ listing: id, buyer });
      if (!order) throw new NotFoundException("Purchase not found.");
      if (order.kind === "consultation") {
        const slot = await manager.findOneBy(ConsultationSlot, { id });
        if (slot && slot.ends > new Date())
          throw new ConflictException(
            "You can review payment after the consultation.",
          );
        if (action === "review")
          throw new ConflictException(
            "Note reviews are only available for notes purchases.",
          );
      }
      if (action === "review") {
        if (order.status !== "released" || order.rating !== null)
          throw new ConflictException(
            "Review after settlement. Each purchase has one review.",
          );
        await repo.update(id, {
          rating: integer(input.rating, 1, 5, "Rating"),
          review: str(input.review, 1200),
        });
      } else {
        if (
          order.status !== "escrow" ||
          order.releaseAt.getTime() <= Date.now()
        )
          throw new ConflictException("The review window is closed.");
        if (action === "accept") await this.settle(manager, order, 0);
        else
          await repo.update(id, {
            status: "disputed",
            dispute: str(input.reason, 1500),
          });
      }
      return { ok: true };
    });
  }

  async resolve(id: string, amount: unknown) {
    return this.store.change(async (manager) => {
      const order = await manager
        .getRepository(SalePurchase)
        .findOneBy({ listing: id, status: "disputed" });
      if (!order) throw new NotFoundException("Open dispute not found.");
      await this.settle(
        manager,
        order,
        integer(amount, 0, order.amount, "Refund"),
      );
      return { ok: true };
    });
  }

  private async settle(
    manager: EntityManager,
    order: SalePurchase,
    refund: number,
  ) {
    const net = order.amount - refund;
    const commission = Math.floor((net * order.commissionBps) / 10000);
    await this.store.transfer(
      manager,
      escrow(order.listing),
      available(order.buyer),
      refund,
      "refund",
      order.listing,
    );
    await this.store.transfer(
      manager,
      escrow(order.listing),
      available(order.seller),
      net - commission,
      "seller earnings",
      order.listing,
    );
    await this.store.transfer(
      manager,
      escrow(order.listing),
      "commission",
      commission,
      "commission",
      order.listing,
    );
    await manager.getRepository(SalePurchase).update(order.listing, {
      status: refund === order.amount ? "refunded" : "released",
      refunded: refund,
      commission,
    } as Partial<SalePurchase>);
    await this.store.notify(
      manager,
      order.buyer,
      order.kind === "notes" ? "purchases" : "wallet",
      refund
        ? "The refund was credited to your wallet."
        : "Your purchase has settled.",
    );
    await this.store.notify(
      manager,
      order.seller,
      order.kind === "notes" ? "trade" : "wallet",
      net
        ? "Sale earnings were released to your wallet."
        : "The disputed sale was refunded.",
    );
  }

  async download(id: string, buyer: string) {
    return this.store.change(async (manager) => {
      if (
        !(await manager
          .getRepository(SalePurchase)
          .existsBy({
            listing: id,
            buyer,
            kind: "notes",
            status: In([...activePurchase]),
          }))
      )
        throw new ForbiddenException(
          "Purchase these notes to download the PDF.",
        );
      const item = await manager
        .getRepository(SaleListing)
        .createQueryBuilder("item")
        .addSelect("item.pdf")
        .where("item.id=:id", { id })
        .getOneOrFail();
      return { file: item.pdf, filename: item.filename };
    });
  }

  async watch(id: string, account: string, enabled: boolean) {
    return this.store.change(async (manager) => {
      const item = await this.requireListing(manager, id);
      if (enabled && item.status !== "live")
        throw new ConflictException("This listing is closed.");
      const repo = manager.getRepository(SaleWatch);
      if (enabled)
        await repo
          .createQueryBuilder()
          .insert()
          .values({ listing: id, account })
          .orIgnore()
          .execute();
      else await repo.delete({ listing: id, account });
      return { ok: true };
    });
  }

  async report(id: string, account: string, reason: unknown) {
    return this.store.change(async (manager) => {
      const item = await this.requireListing(manager, id);
      if (item.hidden || !["live", "sold", "expired"].includes(item.status))
        throw new NotFoundException();
      await manager
        .getRepository(ListingReport)
        .upsert({ listing: id, account, reason: str(reason, 1000) }, [
          "listing",
          "account",
        ]);
      return { ok: true };
    });
  }
}

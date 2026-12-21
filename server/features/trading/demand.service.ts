import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { EntityManager, In, LessThanOrEqual } from "typeorm";
import { str } from "../../shared/fields";
import { optionalMoney } from "./trading-input";
import { SalesService } from "./sales.service";
import {
  DemandClaim,
  DemandJoin,
  NoteDemand,
  SaleListing,
  TradingRules,
} from "./trading.model";
import { TradingStore } from "./trading.store";

const hours = (value: number) => new Date(Date.now() + value * 3600000);
const normalized = (value: string) =>
  value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim();

@Injectable()
export class DemandService {
  constructor(
    private readonly store: TradingStore,
    private readonly sales: SalesService,
  ) {}

  private async request(manager: EntityManager, id: string) {
    const request = await manager.findOneBy(NoteDemand, { id });
    if (!request) throw new NotFoundException("Request not found.");
    return request;
  }

  async stats(manager: EntityManager, requestId: string) {
    const result = await manager
      .getRepository(DemandJoin)
      .createQueryBuilder("member")
      .select("COUNT(*)", "count")
      .addSelect("AVG(member.budget)", "average")
      .where("member.requestId = :requestId", { requestId })
      .getRawOne();
    return {
      count: Number(result.count),
      average:
        result.average === null ? null : Math.round(Number(result.average)),
    };
  }

  private async checkThreshold(
    manager: EntityManager,
    rules: TradingRules,
    request: NoteDemand,
  ) {
    if (request.status !== "collecting" || request.deadline <= new Date())
      return;
    const { count } = await this.stats(manager, request.id);
    if (count < request.threshold) return;
    await manager.update(NoteDemand, request.id, {
      status: "threshold",
      reached: new Date(),
      deadline: hours(rules.submissionHours),
    });
    await this.sales.notifyJoiners(
      manager,
      request.id,
      "Your request reached its threshold. Sellers can now submit notes.",
    );
    await manager.query(
      "INSERT INTO trading_notice (account, target, message, created) SELECT a.id, 'requests', ?, UTC_TIMESTAMP(3) FROM account a LEFT JOIN demand_join j ON j.account = a.id AND j.requestId = ? WHERE a.role = 'student' AND a.approved = 1 AND j.account IS NULL AND EXISTS (SELECT 1 FROM sale_listing s WHERE s.seller = a.id)",
      ["Sellers can now submit notes for " + request.topic + ".", request.id],
    );
  }

  async create(account: string, input: Record<string, unknown>) {
    const course = str(input.course, 60),
      topic = str(input.topic, 90),
      description = str(input.description, 2500);
    const budget = optionalMoney(input.budget, "Maximum budget");
    return this.store.change(async (manager, rules) => {
      const active = await manager.findBy(NoteDemand, {
        status: In(["collecting", "threshold", "bidding"]),
      });
      const matches = active.filter(
        (request) => normalized(request.course) === normalized(course),
      );
      const exact = matches.find(
        (request) => normalized(request.topic) === normalized(topic),
      );
      const words = normalized(topic)
        .split(" ")
        .filter((word) => word.length >= 3);
      const similar = matches.filter((request) =>
        words.some((word) =>
          normalized(request.topic).split(" ").includes(word),
        ),
      );
      if (exact || (similar.length && input.confirmDifferent !== true))
        return {
          similar: (exact
            ? [exact, ...similar.filter((item) => item.id !== exact.id)]
            : similar
          ).map(({ id, course, topic }) => ({ id, course, topic })),
        };

      const request = await manager.save(NoteDemand, {
        creator: account,
        course,
        topic,
        description,
        threshold: rules.threshold,
        status: "collecting",
        created: new Date(),
        deadline: hours(rules.collectionHours),
      });
      await manager.insert(DemandJoin, {
        requestId: request.id,
        account,
        budget,
      });
      await this.checkThreshold(manager, rules, request);
      return { id: request.id };
    });
  }

  async join(account: string, id: string, value: unknown) {
    const budget = optionalMoney(value, "Maximum budget");
    return this.store.change(async (manager, rules) => {
      const request = await this.request(manager, id);
      if (
        !["collecting", "threshold"].includes(request.status) ||
        request.deadline <= new Date()
      )
        throw new ConflictException("This request is closed to new joiners.");
      await manager
        .getRepository(DemandJoin)
        .createQueryBuilder()
        .insert()
        .values({ requestId: id, account, budget })
        .orIgnore()
        .execute();
      await this.checkThreshold(manager, rules, request);
      return { ok: true };
    });
  }

  async claim(seller: string, id: string) {
    return this.store.change(async (manager) => {
      const request = await this.request(manager, id);
      await this.sales.sellerEligible(manager, seller);
      if (request.status !== "threshold" || request.deadline <= new Date())
        throw new ConflictException("Submissions are closed.");
      await manager
        .getRepository(DemandClaim)
        .createQueryBuilder()
        .insert()
        .values({ requestId: id, seller })
        .orIgnore()
        .execute();
      return { ok: true };
    });
  }

  async renew(account: string, id: string) {
    return this.store.change(async (manager, rules) => {
      const request = await this.request(manager, id);
      if (request.creator !== account) throw new ForbiddenException();
      if (request.status !== "expired")
        throw new ConflictException("Only expired requests can be renewed.");
      const changes = {
        status: "collecting" as const,
        deadline: hours(rules.collectionHours),
        reached: null,
      };
      await manager.update(NoteDemand, id, changes);
      await this.checkThreshold(
        manager,
        rules,
        Object.assign(request, changes),
      );
      return { ok: true };
    });
  }

  async highlight(id: string) {
    return this.store.change(async (manager, rules) => {
      const request = await this.request(manager, id);
      if (request.status !== "collecting")
        throw new ConflictException(
          "Only collecting requests can be marked important.",
        );
      if (!request.important) {
        const changes = {
          important: true,
          threshold: Math.max(1, Math.ceil(request.threshold / 2)),
        };
        await manager.update(NoteDemand, id, changes);
        await this.checkThreshold(
          manager,
          rules,
          Object.assign(request, changes),
        );
      }
      return { ok: true };
    });
  }

  async merge(id: string, input: unknown) {
    const destination = str(input, 36);
    return this.store.change(async (manager, rules) => {
      const source = await this.request(manager, id);
      const target = await this.request(manager, destination);
      if (
        id === destination ||
        source.status !== "collecting" ||
        target.status !== "collecting" ||
        source.deadline <= new Date() ||
        target.deadline <= new Date()
      )
        throw new ConflictException("Choose two open collecting requests.");
      const members = await manager.findBy(DemandJoin, { requestId: id });
      if (members.length)
        await manager
          .getRepository(DemandJoin)
          .createQueryBuilder()
          .insert()
          .values(
            members.map(({ account, budget }) => ({
              requestId: destination,
              account,
              budget,
            })),
          )
          .orIgnore()
          .execute();
      await manager.update(NoteDemand, id, { status: "removed" });
      await this.sales.notifyJoiners(
        manager,
        id,
        "A duplicate request was merged. View the combined request in My Requests.",
      );
      await this.checkThreshold(manager, rules, target);
      return { ok: true };
    });
  }

  async remove(id: string) {
    return this.store.change(async (manager) => {
      const request = await this.request(manager, id);
      if (request.status === "removed" || request.status === "fulfilled")
        throw new ConflictException("This request is already closed.");
      const listings = await manager.findBy(SaleListing, {
        requestId: id,
        status: In(["draft", "pending", "live"]),
      });
      for (const item of listings)
        await this.sales.cancelListing(manager, item, true);
      await manager.update(NoteDemand, id, { status: "removed" });
      await this.sales.notifyJoiners(
        manager,
        id,
        "A moderator removed your notes request.",
      );
      return { ok: true };
    });
  }

  async advance(manager: EntityManager, rules: TradingRules, now: Date) {
    const requests = await manager.find(NoteDemand, {
      where: [
        {
          status: In(["collecting", "threshold"]),
          deadline: LessThanOrEqual(now),
        },
        { status: "bidding", deadline: LessThanOrEqual(now) },
      ],
      take: 40,
      order: { deadline: "ASC" },
    });
    for (const request of requests) {
      const id = request.id;
      if (request.status === "collecting") {
        await manager.update(NoteDemand, id, { status: "expired" });
        await this.sales.notifyJoiners(
          manager,
          id,
          "Your request expired before reaching its threshold.",
        );
      } else if (request.status === "threshold") {
        const pending = await manager.findBy(SaleListing, {
          status: "pending",
          approved: true,
          requestId: id,
        });
        const { average } = await this.stats(manager, id);
        const opened = [];
        for (const item of pending) {
          if (!(await this.sales.isSellerSuspended(manager, item.seller))) {
            await this.sales.open(
              manager,
              item,
              rules.useAverageBudget && average !== null ? average : item.base,
            );
            opened.push(item.ends!.getTime());
            await this.store.notify(
              manager,
              item.seller,
              "requests",
              "Bidding has opened for " + item.title + ".",
            );
          }
        }
        if (opened.length) {
          await manager.update(NoteDemand, id, {
            status: "bidding",
            deadline: new Date(Math.max(...opened)),
          });
          await this.sales.notifyJoiners(
            manager,
            id,
            "Bidding has opened for your requested notes.",
          );
        } else {
          await manager.update(NoteDemand, id, {
            deadline: hours(rules.submissionHours),
          });
          await this.sales.notifyJoiners(
            manager,
            id,
            "The submission window was extended while we wait for approved notes.",
          );
        }
      } else {
        const next = await manager.findOne(SaleListing, {
          where: { requestId: id, status: "live" },
          order: { ends: "DESC" },
        });
        if (next?.ends)
          await manager.update(NoteDemand, id, { deadline: next.ends });
        else {
          await manager.update(NoteDemand, id, {
            status: "threshold",
            deadline: hours(rules.submissionHours),
          });
          await this.sales.notifyJoiners(
            manager,
            id,
            "Bidding ended without a sale. Your request is accepting new submissions.",
          );
        }
      }
    }
  }
}

import { Injectable, NotFoundException } from "@nestjs/common";
import { In } from "typeorm";
import { Account } from "../accounts/accounts.model";
import { SalesService } from "./sales.service";
import { integer } from "./trading-input";
import {
  ListingReport,
  SaleListing,
  TradingAccount,
  TradingRules,
} from "./trading.model";
import { TradingStore } from "./trading.store";

@Injectable()
export class TradingAdmin {
  constructor(
    private readonly store: TradingStore,
    private readonly sales: SalesService,
  ) {}

  async rules(input: Record<string, unknown>) {
    return this.store.change(async (manager, rules) => {
      const bounds = {
        commissionBps: [0, 5000],
        threshold: [1, 1000],
        collectionHours: [1, 720],
        submissionHours: [1, 240],
        increment: [1, 100000],
        minTopUp: [1, 10000000],
        minWithdrawal: [1, 10000000],
        reviewHours: [1, 240],
      } as const;
      for (const key of Object.keys(bounds) as Array<keyof typeof bounds>) {
        if (input[key] !== undefined)
          rules[key] = integer(input[key], bounds[key][0], bounds[key][1], key);
      }
      for (const key of ["joinersOnly", "useAverageBudget"] as const) {
        if (typeof input[key] === "boolean") rules[key] = input[key];
      }
      await manager.save(TradingRules, rules);
      return rules;
    });
  }

  async suspend(id: string, suspended: boolean) {
    return this.store.change(async (manager) => {
      if (!(await manager.existsBy(Account, { id, role: "student" })))
        throw new NotFoundException("Seller not found.");
      await manager.upsert(TradingAccount, { id, suspended }, ["id"]);
      if (suspended) {
        const active = await manager.findBy(SaleListing, {
          seller: id,
          status: In(["live", "pending"]),
        });
        for (const item of active)
          await this.sales.cancelListing(manager, item, true);
      }
      await this.store.notify(
        manager,
        id,
        "trade",
        suspended
          ? "Your selling privileges were suspended."
          : "Your selling privileges were restored.",
      );
      return { ok: true };
    });
  }

  async dismissReports(id: string) {
    await this.store.db.manager.delete(ListingReport, { listing: id });
    return { ok: true };
  }
}

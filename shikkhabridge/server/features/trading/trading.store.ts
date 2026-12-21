import {
  ConflictException,
  Injectable,
  ServiceUnavailableException,
} from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import { DataSource, EntityManager } from "typeorm";
import { TradingNotice, TradingRules, WalletMovement } from "./trading.model";

export const available = (id: string) => "available:" + id;
export const held = (id: string) => "held:" + id;
export const escrow = (id: string) => "escrow:" + id;
export const withdrawal = (id: string) => "withdrawal:" + id;
export const sandbox = () => process.env.TRADING_SANDBOX === "true";

@Injectable()
export class TradingStore {
  constructor(@InjectDataSource() readonly db: DataSource) {}

  async change<T>(
    action: (manager: EntityManager, rules: TradingRules) => Promise<T>,
  ) {
    const initial = this.db.getRepository(TradingRules);
    if (!(await initial.existsBy({ id: "default" }))) {
      await initial
        .createQueryBuilder()
        .insert()
        .values({ id: "default" })
        .orIgnore()
        .execute();
    }
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.db.transaction("READ COMMITTED", async (manager) => {
          const repo = manager.getRepository(TradingRules);
          const rules = await repo.findOneOrFail({
            where: { id: "default" },
            lock: { mode: "pessimistic_write" },
          });
          if (rules.sandboxMode === null) {
            rules.sandboxMode = sandbox();
            await repo.update(rules.id, { sandboxMode: rules.sandboxMode });
          }
          if (rules.sandboxMode !== sandbox())
            throw new ServiceUnavailableException(
              "Use a separate trading database when changing payment mode.",
            );
          return action(manager, rules);
        });
      } catch (error) {
        if (
          attempt >= 2 ||
          (error as { code?: string }).code !== "ER_LOCK_DEADLOCK"
        )
          throw error;
      }
    }
  }

  async balance(manager: EntityManager, account: string) {
    const aggregate = await manager
      .getRepository(WalletMovement)
      .createQueryBuilder("move")
      .select(
        "COALESCE(SUM(CASE WHEN move.credit = :account THEN move.amount ELSE -move.amount END), 0)",
        "balance",
      )
      .where("move.credit = :account OR move.debit = :account", { account })
      .getRawOne<{ balance: string }>();
    return Number(aggregate?.balance ?? 0);
  }

  async transfer(
    manager: EntityManager,
    debit: string,
    credit: string,
    amount: number,
    kind: string,
    reference: string,
  ) {
    if (!amount) return;
    if (!Number.isSafeInteger(amount) || amount < 0 || debit === credit)
      throw new Error("Invalid ledger transfer");
    if (debit !== "gateway" && (await this.balance(manager, debit)) < amount)
      throw new ConflictException("Insufficient funds for this operation.");
    await manager
      .getRepository(WalletMovement)
      .insert({ debit, credit, amount, kind, reference, created: new Date() });
  }

  async notify(
    manager: EntityManager,
    account: string,
    target: TradingNotice["target"],
    message: string,
  ) {
    await manager
      .getRepository(TradingNotice)
      .insert({ account, target, message, created: new Date() });
  }
}

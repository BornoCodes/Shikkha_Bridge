import {
  Injectable,
  Logger,
  Module,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";
import { AccountsModule } from "../accounts/accounts.module";
import { DemandService } from "./demand.service";
import { SalesService } from "./sales.service";
import { TradingAdmin } from "./trading-admin.service";
import { TradingController } from "./trading.controller";
import { TradingQueries } from "./trading-queries.service";
import { TradingStore } from "./trading.store";
import { WalletService } from "./wallet.service";

@Injectable()
class TradingScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger(TradingScheduler.name);
  private timers: NodeJS.Timeout[] = [];
  private running = false;
  private reconciling = false;

  constructor(
    private readonly store: TradingStore,
    private readonly sales: SalesService,
    private readonly demand: DemandService,
    private readonly wallet: WalletService,
  ) {}

  onModuleInit() {
    void this.closeAuctions();
    this.timers = [
      setInterval(() => void this.closeAuctions(), 5000),
      setInterval(() => void this.reconcile(), 60000),
    ];
    this.timers.forEach((timer) => timer.unref());
  }
  onModuleDestroy() {
    this.timers.forEach((timer) => clearInterval(timer));
  }

  private async closeAuctions() {
    if (this.running) return;
    this.running = true;
    try {
      await this.store.change(async (manager, rules) => {
        const now = new Date();
        await this.sales.expire(manager, rules, now);
        await this.demand.advance(manager, rules, now);
      });
    } catch (error) {
      this.log.error(
        "Auction and demand maintenance failed (" +
          (error instanceof Error ? error.name : "unknown error") +
          ").",
      );
    } finally {
      this.running = false;
    }
  }

  private async reconcile() {
    if (this.reconciling) return;
    this.reconciling = true;
    try {
      await this.wallet.sweep();
    } catch {
      this.log.error("Payment reconciliation failed.");
    } finally {
      this.reconciling = false;
    }
  }
}

@Module({
  imports: [AccountsModule],
  controllers: [TradingController],
  providers: [
    TradingStore,
    SalesService,
    DemandService,
    WalletService,
    TradingQueries,
    TradingAdmin,
    TradingScheduler,
  ],
})
export class TradingModule {}

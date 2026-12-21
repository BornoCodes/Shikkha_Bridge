import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import {
  EntityManager,
  In,
  LessThanOrEqual,
  MoreThan,
  Not,
  IsNull,
} from "typeorm";
import { str } from "../../shared/fields";
import { Bkash } from "../marketplace/bkash";
import { SalesService } from "./sales.service";
import { money } from "./trading-input";
import {
  TradingAccount,
  TradingRules,
  WalletOrder,
  WalletWithdrawal,
} from "./trading.model";
import { available, sandbox, TradingStore, withdrawal } from "./trading.store";

@Injectable()
export class WalletService {
  private readonly gateway = new Bkash();
  constructor(
    private readonly store: TradingStore,
    private readonly sales: SalesService,
  ) {}

  private orderView(order: WalletOrder) {
    const {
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
    } = order;
    return {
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
    };
  }

  async start(account: string, input: Record<string, unknown>) {
    const nonce = str(input.nonce, 70);
    const listing = str(input.listing, 36, false) || null;
    const consultation = str(input.consultation, 36, false) || null;
    if (listing && consultation)
      throw new BadRequestException("Choose one item per checkout.");
    const { order, fresh } = await this.store.change(async (manager, rules) => {
      const repo = manager.getRepository(WalletOrder);
      const existing = await repo.findOneBy({ account, nonce });
      if (existing) {
        if (
          existing.listing !== listing ||
          existing.consultation !== consultation ||
          (!listing && !consultation && existing.amount !== input.amount)
        )
          throw new ConflictException(
            "This payment key belongs to a different order.",
          );
        return { order: existing, fresh: false };
      }
      const amount = listing
        ? await this.sales.checkoutPrice(manager, rules, listing, account)
        : consultation
          ? await this.sales.consultationPrice(manager, consultation)
          : money(input.amount, "Top-up", rules.minTopUp);
      const order = await repo.save(
        repo.create({
          account,
          nonce,
          listing,
          consultation,
          amount,
          gateway: sandbox() ? "sandbox" : "bkash",
          status: "pending",
          created: new Date(),
          expires: new Date(Date.now() + 15 * 60000),
        }),
      );
      return { order, fresh: true };
    });
    if (!fresh || order.gateway === "sandbox") return this.orderView(order);

    try {
      const checkout = await this.gateway.create(
        order.id,
        order.id,
        order.amount / 100,
        account,
        "trading",
      );
      await this.store.change(async (manager) => {
        await manager.update(WalletOrder, order.id, {
          providerPayment: checkout.id,
          checkoutUrl: checkout.url,
        });
      });
      return this.orderView(
        Object.assign(order, { checkoutUrl: checkout.url }),
      );
    } catch (error) {
      await this.store.change(async (manager) => {
        await manager.update(
          WalletOrder,
          { id: order.id, status: "pending", providerPayment: IsNull() },
          { status: "failed" },
        );
      });
      throw error;
    }
  }

  private async capture(
    manager: EntityManager,
    rules: TradingRules,
    order: WalletOrder,
    transaction: string,
  ) {
    if (order.status === "successful" || order.status === "refunded") return;
    const duplicate = await manager.findOneBy(WalletOrder, {
      providerTransaction: transaction,
    });
    if (duplicate && duplicate.id !== order.id)
      throw new ConflictException(
        "This gateway transaction has already been credited.",
      );
    await manager.update(WalletOrder, order.id, {
      status: "successful",
      providerTransaction: transaction,
      checkoutUrl: null,
    });
    order.status = "successful";
    order.providerTransaction = transaction;
    await this.store.transfer(
      manager,
      "gateway",
      available(order.account),
      order.amount,
      order.listing || order.consultation ? "checkout payment" : "top-up",
      order.id,
    );
    const purchased = order.listing
      ? await this.sales.fulfillCheckout(
          manager,
          rules,
          order.listing,
          order.account,
          order.amount,
        )
      : order.consultation
        ? await this.sales.fulfillConsultation(
            manager,
            rules,
            order.consultation,
            order.account,
            order.amount,
          )
        : false;
    await this.store.notify(
      manager,
      order.account,
      "wallet",
      order.listing || order.consultation
        ? purchased
          ? "Checkout succeeded."
          : "The item became unavailable during checkout. The payment was credited to your wallet."
        : "Your wallet top-up succeeded.",
    );
  }

  async demo(account: string, id: string, action: string) {
    if (!sandbox()) throw new NotFoundException();
    return this.store.change(async (manager, rules) => {
      const order = await manager.findOneBy(WalletOrder, {
        id,
        account,
        gateway: "sandbox",
      });
      if (!order) throw new NotFoundException();
      if (order.status === "pending") {
        if (order.expires <= new Date())
          throw new ConflictException("This test order has expired.");
        if (action === "confirm")
          await this.capture(manager, rules, order, "demo-" + order.id);
        else {
          order.status = action === "fail" ? "failed" : "cancelled";
          await manager.update(WalletOrder, id, { status: order.status });
          await this.store.notify(
            manager,
            account,
            "wallet",
            "Test payment " + order.status + ".",
          );
        }
      }
      return this.orderView(order);
    });
  }

  async callback(
    id: string,
    paymentId: string | undefined,
    status: string | undefined,
  ) {
    if (sandbox() || !paymentId || paymentId.length > 160)
      throw new NotFoundException();
    const order = await this.store.db.manager.findOneBy(WalletOrder, {
      id,
      providerPayment: paymentId,
      gateway: "bkash",
    });
    if (!order) throw new NotFoundException();
    if (order.status !== "successful" && order.status !== "refunded") {
      const responder =
        status === "success"
          ? await this.gateway.complete(paymentId)
          : await this.gateway.status(paymentId);
      await this.applyVerified(order, responder);
    }
  }

  private async applyVerified(
    order: WalletOrder,
    result: Record<string, unknown>,
  ) {
    if (result.paymentID !== order.providerPayment) return;
    if (result.transactionStatus === "Completed") {
      const amount = String(result.amount);
      if (
        !/^\d+([.]\d{1,2})?$/.test(amount) ||
        Math.round(Number(amount) * 100) !== order.amount ||
        result.currency !== "BDT" ||
        result.merchantInvoiceNumber !== order.id ||
        typeof result.trxID !== "string" ||
        !/^[A-Za-z0-9]{1,160}$/.test(result.trxID)
      ) {
        await this.store.db.manager.update(WalletOrder, order.id, {
          gatewayIssue: "Gateway details did not match",
        });
        throw new BadGatewayException(
          "The gateway response did not match this order.",
        );
      }
      const transaction = result.trxID;
      await this.store.change(async (manager, rules) => {
        const current = await manager.findOneByOrFail(WalletOrder, {
          id: order.id,
          providerPayment: order.providerPayment!,
        });
        await this.capture(manager, rules, current, transaction);
      });
    } else {
      const status =
        result.transactionStatus === "Cancelled"
          ? "cancelled"
          : result.transactionStatus === "Failed"
            ? "failed"
            : null;
      if (status)
        await this.store.change(async (manager) => {
          const updated = await manager.update(
            WalletOrder,
            { id: order.id, status: "pending" },
            { status, checkoutUrl: null },
          );
          if (updated.affected)
            await this.store.notify(
              manager,
              order.account,
              "wallet",
              "Payment " + status + ".",
            );
        });
    }
  }

  async sweep() {
    await this.store.change(async (manager) => {
      await manager.update(
        WalletOrder,
        { status: "pending", expires: LessThanOrEqual(new Date()) },
        { status: "expired", checkoutUrl: null },
      );
    });
    if (sandbox()) return;
    const pending = {
      gateway: "bkash" as const,
      providerPayment: Not(IsNull()),
      status: In(["pending", "expired"]),
      created: MoreThan(new Date(Date.now() - 24 * 3600000)),
    };
    const orders = await this.store.db.manager.find(WalletOrder, {
      where: [
        { ...pending, checked: IsNull() },
        { ...pending, checked: LessThanOrEqual(new Date(Date.now() - 60000)) },
      ],
      order: { checked: "ASC", created: "ASC" },
      take: 10,
    });
    const results = await Promise.allSettled(
      orders.map(async (order) => {
        await this.store.db.manager.update(WalletOrder, order.id, {
          checked: new Date(),
        });
        await this.applyVerified(
          order,
          await this.gateway.status(order.providerPayment!),
        );
      }),
    );
    if (results.some((result) => result.status === "rejected"))
      throw new BadGatewayException(
        "Some gateway orders could not be reconciled.",
      );
  }

  private key() {
    const raw = process.env.TRADING_PAYOUT_KEY ?? "";
    if (!/^[0-9a-f]{64}$/i.test(raw))
      throw new ServiceUnavailableException(
        "Configure the payout encryption key.",
      );
    return Buffer.from(raw, "hex");
  }

  private seal(account: string, destination: string) {
    if (sandbox()) return "";
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", this.key(), iv);
    cipher.setAAD(Buffer.from(account));
    return Buffer.concat([
      iv,
      cipher.update(destination),
      cipher.final(),
      cipher.getAuthTag(),
    ]).toString("base64");
  }

  async payoutDestination(id: string) {
    const item = await this.store.db
      .getRepository(WalletWithdrawal)
      .createQueryBuilder("item")
      .addSelect("item.method")
      .where("item.id = :id AND item.status = 'approved'", { id })
      .getOne();
    if (!item) throw new NotFoundException("Approved withdrawal not found.");
    if (sandbox()) return { destination: item.methodLabel };
    const data = Buffer.from(item.method, "base64");
    const decipher = createDecipheriv(
      "aes-256-gcm",
      this.key(),
      data.subarray(0, 12),
    );
    decipher.setAAD(Buffer.from(item.account));
    decipher.setAuthTag(data.subarray(-16));
    return {
      destination: Buffer.concat([
        decipher.update(data.subarray(12, -16)),
        decipher.final(),
      ]).toString(),
    };
  }

  async saveMethod(account: string, input: Record<string, unknown>) {
    const channel = str(input.channel, 7);
    const destination = str(input.destination, 32);
    if (
      !["bKash", "Nagad", "Bank"].includes(channel) ||
      !(channel === "Bank"
        ? /^[0-9]{6,32}$/.test(destination)
        : /^01\d{9}$/.test(destination))
    )
      throw new BadRequestException("Enter a valid payout destination.");
    const methodLabel = channel + " ••••" + destination.slice(-4);
    const method = this.seal(account, channel + " " + destination);
    return this.store.change(async (manager) => {
      await manager.upsert(
        TradingAccount,
        { id: account, method, methodLabel },
        ["id"],
      );
      return { methodLabel };
    });
  }

  async withdraw(account: string, value: unknown) {
    return this.store.change(async (manager, rules) => {
      const amount = money(value, "Withdrawal", rules.minWithdrawal);
      const profile = await manager
        .getRepository(TradingAccount)
        .createQueryBuilder("profile")
        .addSelect("profile.method")
        .where("profile.id = :account", { account })
        .getOne();
      if (!profile?.methodLabel || profile.method === null)
        throw new ConflictException("Save a payout destination first.");
      if (profile.suspended)
        throw new ConflictException(
          "Withdrawals are suspended for this account.",
        );
      const item = await manager.save(WalletWithdrawal, {
        account,
        amount,
        method: profile.method,
        methodLabel: profile.methodLabel,
        status: "requested",
        created: new Date(),
      });
      await this.store.transfer(
        manager,
        available(account),
        withdrawal(item.id),
        amount,
        "withdrawal hold",
        item.id,
      );
      return { id: item.id };
    });
  }

  async markWithdrawal(id: string, action: string, value: unknown) {
    return this.store.change(async (manager) => {
      const item = await manager.findOneBy(WalletWithdrawal, { id });
      if (!item) throw new NotFoundException();
      if (item.status === action) return { ok: true };
      if (item.status !== "requested" && item.status !== "approved")
        throw new ConflictException("This withdrawal is closed.");
      if (
        (action === "approved" && item.status !== "requested") ||
        (action === "paid" && item.status !== "approved")
      )
        throw new ConflictException(
          "Approve the withdrawal before recording payment.",
        );
      const status = action as WalletWithdrawal["status"];
      const reference = status === "paid" ? str(value, 160) : null;
      if (
        reference &&
        (await manager.existsBy(WalletWithdrawal, { reference }))
      )
        throw new ConflictException(
          "This payout reference has already been recorded.",
        );
      if (status === "paid")
        await this.store.transfer(
          manager,
          withdrawal(id),
          "gateway",
          item.amount,
          "withdrawal paid",
          id,
        );
      if (status === "rejected")
        await this.store.transfer(
          manager,
          withdrawal(id),
          available(item.account),
          item.amount,
          "withdrawal returned",
          id,
        );
      await manager.update(WalletWithdrawal, id, { status, reference });
      await this.store.notify(
        manager,
        item.account,
        "wallet",
        "Your withdrawal was " + status + ".",
      );
      return { ok: true };
    });
  }
}

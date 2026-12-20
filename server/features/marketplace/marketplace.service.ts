import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import { DataSource } from "typeorm";
import { randomUUID } from "node:crypto";
import { Account } from "../accounts/accounts.model";
import { MarketPost, Payout } from "./marketplace.model";
import { Bkash } from "./bkash";
import { settlePayout } from "./payout";

import { str } from "../../shared/fields";

@Injectable()
export class MarketplaceService {
  private readonly gateway = new Bkash();
  constructor(@InjectDataSource() private readonly db: DataSource) {}
  async market(account: Account) {
    const posts = await this.db
      .getRepository(MarketPost)
      .findBy({ removed: false });
    const payouts = await this.db
      .getRepository(Payout)
      .findBy({ seller: account.id });
    const statuses = new Map(
      payouts.map((payout) => [payout.id, payout.status]),
    );
    return posts.reverse().map(({ id, owner, data }) => {
      const { title, subject, body, author, filename, auctionFile } =
        this.publicData(owner, account, data);
      return {
        id,
        title,
        subject,
        body,
        author,
        filename,
        file: auctionFile,
        owned: owner === account.id,
        winning: data.bidder === account.id,
        votes: Object.values(data.votes).reduce((sum, vote) => sum + vote, 0),
        auction: Boolean(data.ends),
        bid: data.bid,
        ends: data.ends,
        paid: data.payment?.status === "paid",
        payout: owner === account.id ? statuses.get(id) : undefined,
        comments: data.comments,
        vote: data.votes[account.id] || 0,
      };
    });
  }
  private publicData(
    owner: string,
    account: Account,
    data: MarketPost["data"],
  ) {
    return {
      ...data,
      auctionFile:
        owner === account.id ||
        (data.bidder === account.id && data.payment?.status === "paid")
          ? data.file
          : undefined,
    };
  }
  async post(account: Account, input: Record<string, unknown>) {
    const file = str(input.file, 1030000, false),
      filename = str(input.filename, 200, false);
    if (
      file &&
      (!/\.(pdf|png|jpe?g|webp|docx?|txt)$/i.test(filename) ||
        !/^data:[^;,]*;base64,[A-Za-z0-9+/=]+$/.test(file))
    )
      throw new BadRequestException("Attachment format is unsupported.");
    const data = {
      title: str(input.title, 120),
      subject: str(input.subject, 60),
      body: str(input.body, 4000),
      author: account.name,
      file,
      filename,
      votes: {},
      comments: [],
      ends: 0,
      bid: 0,
      reports: [],
    };
    return this.db.getRepository(MarketPost).save({ owner: account.id, data });
  }
  async react(
    account: Account,
    action: string,
    input: Record<string, unknown>,
  ) {
    return this.db.transaction(async (manager) => {
      const repo = manager.getRepository(MarketPost);
      const post = await repo.findOne({
        where: { id: str(input.id, 40), removed: false },
        lock: { mode: "pessimistic_write" },
      });
      if (!post) throw new NotFoundException("Notes are no longer available.");
      const data = post.data;
      if (action === "vote") {
        const vote = Number(input.vote);
        if (![-1, 0, 1].includes(vote) || post.owner === account.id)
          throw new BadRequestException(
            "Only other users can request your notes.",
          );
        if (vote) data.votes[account.id] = vote;
        else delete data.votes[account.id];
        if (
          !data.ends &&
          Object.values(data.votes).filter((value) => value === 1).length >= 10
        )
          data.ends = Date.now() + 86400000;
      } else if (action === "bid") {
        const bid = Number(input.bid);
        if (
          !data.ends ||
          data.ends <= Date.now() ||
          post.owner === account.id ||
          !Number.isSafeInteger(bid) ||
          bid <= data.bid ||
          bid > 1000000
        )
          throw new BadRequestException(
            "Enter a higher whole-taka bid for an open auction.",
          );
        data.bid = bid;
        data.bidder = account.id;
      } else if (action === "comment") {
        if (data.comments.length >= 250)
          throw new BadRequestException(
            "This thread has reached its comment limit.",
          );
        data.comments.push(account.name + ": " + str(input.message, 1500));
      } else if (action === "report") {
        if (!data.reports.includes(account.id)) data.reports.push(account.id);
      } else if (action === "dispute") {
        if (data.bidder !== account.id && post.owner !== account.id)
          throw new ForbiddenException();
        data.dispute = str(input.message, 1000);
      } else if (action === "checkout") {
        if (
          !data.ends ||
          data.ends > Date.now() ||
          data.bidder !== account.id ||
          data.payment?.status === "paid"
        )
          throw new ForbiddenException(
            "Only the winning bidder can pay once the auction closes.",
          );
        if (data.payment) {
          const status = await this.gateway.status(data.payment.id);
          if (status.transactionStatus === "Completed") {
            this.verifyPayment(post, status);
            await repo.save(post);
            return { paid: true };
          }
          if (
            !["Cancelled", "Failed", "Expired"].includes(
              status.transactionStatus,
            )
          )
            return { url: data.payment.url };
        }
        const invoice = randomUUID().replace(/-/g, "").slice(0, 20);
        const payment = await this.gateway.create(
          post.id,
          invoice,
          data.bid,
          account.id,
        );
        data.payment = { ...payment, invoice, status: "pending" };
        await repo.save(post);
        return { url: payment.url };
      } else throw new NotFoundException();
      await repo.save(post);
      return { ok: true };
    });
  }
  async callback(id: string, paymentID: string, status: string) {
    return this.db.transaction(async (manager) => {
      const repo = manager.getRepository(MarketPost);
      const post = await repo.findOne({
        where: { id },
        lock: { mode: "pessimistic_write" },
      });
      const payment = post?.data.payment;
      if (!post || !payment || payment.id !== paymentID) return "mismatch";
      if (payment.status === "paid") return "paid";
      if (status !== "success") return "pending";
      const result = await this.gateway.complete(paymentID);
      this.verifyPayment(post, result);
      await repo.save(post);
      return "paid";
    });
  }
  private verifyPayment(post: MarketPost, result: Record<string, unknown>) {
    const payment = post.data.payment!;
    if (
      result.transactionStatus !== "Completed" ||
      typeof result.trxID !== "string" ||
      !result.trxID ||
      result.paymentID !== payment.id ||
      Number(result.amount) !== post.data.bid ||
      result.currency !== "BDT" ||
      result.merchantInvoiceNumber !== payment.invoice
    )
      throw new ConflictException("Payment details could not be verified.");
    payment.status = "paid";
    payment.transaction = result.trxID;
  }
  async payout(account: Account, input: Record<string, unknown>) {
    const id = str(input.id, 40);
    const destination = str(input.destination, 20).replace(/^\+?88(?=01)/, "");
    if (!/^01[3-9][0-9]{8}$/.test(destination))
      throw new BadRequestException("Enter a valid bKash wallet number.");
    return this.db.transaction(async (manager) => {
      const post = await manager.getRepository(MarketPost).findOne({
        where: { id },
        lock: { mode: "pessimistic_write" },
      });
      if (
        !post ||
        post.owner !== account.id ||
        post.data.payment?.status !== "paid" ||
        !post.data.payment.transaction
      )
        throw new ForbiddenException(
          "Only the seller can request a payout for a paid auction.",
        );
      if (post.data.dispute)
        throw new ConflictException(
          "Resolve the dispute before requesting settlement.",
        );
      const repo = manager.getRepository(Payout);
      const previous = await repo.findOneBy({ id });
      if (previous) return { status: previous.status };
      const payout = await repo.save({
        id,
        seller: account.id,
        destination,
        amount: post.data.bid,
        paymentReference: post.data.payment.transaction,
        status: "requested",
      });
      return { status: payout.status };
    });
  }
  async disburse(id: string) {
    return this.db.transaction(async (manager) => {
      const post = await manager.getRepository(MarketPost).findOne({
        where: { id },
        lock: { mode: "pessimistic_write" },
      });
      const payout = await manager.getRepository(Payout).findOneBy({ id });
      if (!post || !payout) throw new NotFoundException();
      if (payout.status === "paid") return { status: payout.status };
      if (post.data.dispute)
        throw new ConflictException("Resolve the dispute before settlement.");
      Object.assign(payout, await settlePayout(payout));
      await manager.getRepository(Payout).save(payout);
      return { status: payout.status };
    });
  }
}

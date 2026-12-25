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
import {
  MarketPost,
  NoteStatus,
  Payout,
  PostData,
} from "./marketplace.model";
import { Bkash } from "./bkash";
import { SslCommerz } from "./sslcommerz";
import { settlePayout } from "./payout";
import { str } from "../../shared/fields";

const NOTES_REQUEST_THRESHOLD = 10;

@Injectable()
export class MarketplaceService {
  private readonly gateway = new Bkash();
  private readonly sslcommerz = new SslCommerz();

  constructor(@InjectDataSource() private readonly db: DataSource) {}

  private requesterList(data: PostData): string[] {
    if (Array.isArray(data.requesters)) return data.requesters;
    return Object.entries(data.votes || {})
      .filter(([, vote]) => vote === 1)
      .map(([userId]) => userId);
  }

  private resolvedStatus(data: PostData): NoteStatus {
    if (data.status) return data.status;
    if (data.ends > 0) return "published";
    return "requested";
  }

  private resolvedThreshold(data: PostData): number {
    return typeof data.threshold === "number" && data.threshold > 0
      ? data.threshold
      : NOTES_REQUEST_THRESHOLD;
  }

  private sellerId(post: MarketPost): string {
    return post.data.teacherId || post.owner;
  }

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

    return posts.reverse().map((post) => {
      const { id, owner, data } = post;
      const requesters = this.requesterList(data);
      const threshold = this.resolvedThreshold(data);
      const status = this.resolvedStatus(data);
      const requestCount = requesters.length;
      const thresholdReached = requestCount >= threshold;
      const seller = this.sellerId(post);
      const { auctionFile, unlockedNotes } = this.publicData(
        post,
        account,
        status,
      );
      const now = Date.now();
      const biddingOpen =
        status === "published" && data.ends > 0 && data.ends > now;
      const biddingEnded =
        status === "published" && data.ends > 0 && data.ends <= now;

      return {
        id,
        title: data.title,
        subject: data.subject,
        body: data.body,
        author: data.author,
        teacherName: data.teacherName,
        teacherId: data.teacherId,
        status,
        requestCount,
        threshold,
        thresholdReached,
        thresholdReachedAt: data.thresholdReachedAt,
        requestedByMe: requesters.includes(account.id),
        filename: data.filename,
        file: auctionFile,
        notesContent: unlockedNotes,
        owned: seller === account.id,
        createdByMe: owner === account.id,
        winning: data.bidder === account.id,
        votes: requestCount,
        auction: status === "published" && data.ends > 0,
        biddingOpen,
        biddingEnded,
        startingBid: data.startingBid || 50,
        biddingDurationMinutes: data.biddingDurationMinutes || 1440,
        bid: data.bid,
        bidderName: data.bidderName,
        bidCount: (data.bids || []).length,
        bids: (data.bids || []).slice(-12).reverse().map((entry) => ({
          bidderName: entry.bidderName,
          amount: entry.amount,
          placedAt: entry.placedAt,
          isMe: entry.bidderId === account.id,
        })),
        ends: data.ends,
        publishedAt: data.publishedAt,
        paid: data.payment?.status === "paid",
        paymentMethod: data.payment?.method,
        paymentTransaction:
          data.bidder === account.id || seller === account.id
            ? data.payment?.transaction
            : undefined,
        paymentPaidAt: data.payment?.paidAt,
        payout: seller === account.id ? statuses.get(id) : undefined,
        comments: data.comments || [],
        vote: requesters.includes(account.id) ? 1 : 0,
      };
    });
  }

  private publicData(post: MarketPost, account: Account, status: NoteStatus) {
    const data = post.data;
    const isSeller = this.sellerId(post) === account.id;
    const isPaidWinner =
      status === "published" &&
      data.ends > 0 &&
      data.ends <= Date.now() &&
      data.bidder === account.id &&
      data.payment?.status === "paid";
    const canAccessNotes = isSeller || isPaidWinner;
    return {
      auctionFile: canAccessNotes ? data.file : undefined,
      unlockedNotes: canAccessNotes ? data.notesContent : undefined,
    };
  }

  async notifications(account: Account) {
    const posts = await this.db
      .getRepository(MarketPost)
      .findBy({ removed: false });
    const now = Date.now();
    const items: Array<{
      id: string;
      kind:
        | "teacher_approved"
        | "threshold_reached"
        | "preparing_reminder"
        | "bidding_won"
        | "notes_published"
        | "notes_unlocked";
      title: string;
      detail: string;
      route: string;
      targetId?: string;
      createdAt: number;
    }> = [];

    if (account.role === "teacher" && account.approved) {
      items.push({
        id: `teacher-approved:${account.id}`,
        kind: "teacher_approved",
        title: "Your tutor account is approved",
        detail: "You can now prepare, upload, and publish notes for eligible requests (10+ students).",
        route: "teacher-notes",
        createdAt: now,
      });
    }

    for (const post of posts) {
      const data = post.data;
      const requesters = this.requesterList(data);
      const threshold = this.resolvedThreshold(data);
      const status = this.resolvedStatus(data);

      if (account.role === "teacher") {
        if (status === "requested" && requesters.length >= threshold) {
          items.push({
            id: `threshold:${post.id}`,
            kind: "threshold_reached",
            title: `${data.title} reached ${requesters.length} student requests`,
            detail: `${data.subject} · Ready for you to prepare and upload notes`,
            route: "teacher-notes",
            createdAt: data.thresholdReachedAt || now,
          });
        } else if (
          status === "preparing" &&
          (!data.teacherId || data.teacherId === account.id)
        ) {
          items.push({
            id: `preparing:${post.id}`,
            kind: "preparing_reminder",
            title: `Notes in progress: ${data.title}`,
            detail: `${data.subject} · Upload and publish when ready`,
            route: "teacher-notes",
            createdAt: data.thresholdReachedAt || now,
          });
        }
      } else if (account.role === "student") {
        if (
          status === "published" &&
          data.ends > 0 &&
          data.ends <= now &&
          data.bidder === account.id &&
          data.payment?.status !== "paid"
        ) {
          items.push({
            id: `won:${post.id}`,
            kind: "bidding_won",
            title: `You won the bid for "${data.title}" (৳${data.bid})`,
            detail: `Complete payment via ${data.payment?.provider?.startsWith("bkash") ? "bKash" : "SSLCommerz / bKash"} to unlock your notes`,
            route: "payment",
            targetId: post.id,
            createdAt: data.ends,
          });
        } else if (
          status === "published" &&
          data.ends > 0 &&
          data.ends <= now &&
          data.bidder === account.id &&
          data.payment?.status === "paid"
        ) {
          items.push({
            id: `unlocked:${post.id}`,
            kind: "notes_unlocked",
            title: `Notes unlocked: "${data.title}"`,
            detail: `Your ${data.payment?.method || (data.payment?.provider?.startsWith("bkash") ? "bKash" : "SSLCommerz")} payment is verified — open to read or download`,
            route: "payment",
            targetId: post.id,
            createdAt: data.payment.paidAt || now,
          });
        } else if (
          status === "published" &&
          data.ends > now &&
          requesters.includes(account.id)
        ) {
          items.push({
            id: `published:${post.id}`,
            kind: "notes_published",
            title: `Requested notes published: "${data.title}"`,
            detail: `Prepared by ${data.teacherName || data.author} · Bidding is now open`,
            route: "auction",
            createdAt: data.publishedAt || now,
          });
        }
      }
    }

    return items.sort((a, b) => b.createdAt - a.createdAt);
  }

  /** Feature 1: Students request notes for a specific subject/topic. */
  async requestTopic(account: Account, input: Record<string, unknown>) {
    const title = str(input.title, 120);
    const subject = str(input.subject, 60);
    const body = str(input.body, 4000);

    const existing = await this.db
      .getRepository(MarketPost)
      .findBy({ removed: false });
    const duplicate = existing.find(
      (post) =>
        this.resolvedStatus(post.data) !== "published" &&
        post.data.title.trim().toLowerCase() === title.trim().toLowerCase() &&
        post.data.subject.trim().toLowerCase() === subject.trim().toLowerCase(),
    );
    if (duplicate) {
      return this.toggleRequest(account, { id: duplicate.id, joinOnly: true });
    }

    const data: PostData = {
      title,
      subject,
      body,
      author: account.name,
      status: "requested",
      requesters: [account.id],
      threshold: NOTES_REQUEST_THRESHOLD,
      votes: { [account.id]: 1 },
      comments: [],
      ends: 0,
      bid: 0,
      bids: [],
      reports: [],
    };
    return this.db.getRepository(MarketPost).save({ owner: account.id, data });
  }

  /** Feature 1: Students join or withdraw a request; hitting 10 notifies teachers. */
  async toggleRequest(account: Account, input: Record<string, unknown>) {
    return this.db.transaction(async (manager) => {
      const repo = manager.getRepository(MarketPost);
      const post = await repo.findOne({
        where: { id: str(input.id, 40), removed: false },
        lock: { mode: "pessimistic_write" },
      });
      if (!post) throw new NotFoundException("Notes request could not be found.");
      const data = post.data;
      const status = this.resolvedStatus(data);
      if (status === "published") {
        throw new BadRequestException(
          "These notes are already published for bidding.",
        );
      }
      const requesters = new Set(this.requesterList(data));
      const alreadyRequested = requesters.has(account.id);
      if (alreadyRequested && !input.joinOnly) {
        if (status === "preparing") {
          throw new BadRequestException(
            "A teacher is already preparing these notes.",
          );
        }
        requesters.delete(account.id);
        delete data.votes[account.id];
      } else {
        requesters.add(account.id);
        data.votes[account.id] = 1;
      }
      data.requesters = [...requesters];
      data.threshold = this.resolvedThreshold(data);
      data.status = status;

      const reached = data.requesters.length >= data.threshold;
      if (reached && !data.thresholdReachedAt) {
        data.thresholdReachedAt = Date.now();
      }
      await repo.save(post);
      return {
        ok: true,
        id: post.id,
        requestCount: data.requesters.length,
        threshold: data.threshold,
        thresholdReached: reached,
      };
    });
  }

  /** Feature 1: Teacher marks topic as "Being Prepared" (ONLY after 10 student requests). */
  async markPreparing(teacher: Account, input: Record<string, unknown>) {
    return this.db.transaction(async (manager) => {
      const repo = manager.getRepository(MarketPost);
      const post = await repo.findOne({
        where: { id: str(input.id, 40), removed: false },
        lock: { mode: "pessimistic_write" },
      });
      if (!post) throw new NotFoundException("Notes request could not be found.");
      const data = post.data;
      const status = this.resolvedStatus(data);
      if (status === "published") {
        throw new BadRequestException("These notes have already been published.");
      }
      const requesters = this.requesterList(data);
      const threshold = this.resolvedThreshold(data);
      if (requesters.length < threshold) {
        throw new BadRequestException(
          `At least ${threshold} students must request this topic before a teacher can prepare or upload notes (currently ${requesters.length}/${threshold}).`,
        );
      }
      data.status = "preparing";
      data.teacherId = teacher.id;
      data.teacherName = teacher.name;
      if (!data.thresholdReachedAt) data.thresholdReachedAt = Date.now();
      await repo.save(post);
      return { ok: true, status: "preparing" };
    });
  }

  /** Feature 1 & 2: Teacher uploads and publishes notes (ONLY after 10 requests), opening bidding. */
  async publishTeacherNotes(teacher: Account, input: Record<string, unknown>) {
    const file = str(input.file, 1030000, false);
    const filename = str(input.filename, 200, false);
    if (
      file &&
      (!/\.(pdf|png|jpe?g|webp|docx?|txt)$/i.test(filename) ||
        !/^data:[^;,]*;base64,[A-Za-z0-9+/=]+$/.test(file))
    ) {
      throw new BadRequestException("Attachment format is unsupported.");
    }
    const notesContent = str(input.notesContent, 24000, false);
    if (!notesContent && !file) {
      throw new BadRequestException(
        "Provide either written notes content or upload a notes file attachment.",
      );
    }
    const startingBid =
      input.startingBid === undefined || input.startingBid === ""
        ? 50
        : Number(input.startingBid);
    if (!Number.isSafeInteger(startingBid) || startingBid < 10 || startingBid > 100000) {
      throw new BadRequestException(
        "Starting bid must be a whole number between ৳10 and ৳100,000.",
      );
    }
    const durationMinutes =
      input.biddingDurationMinutes === undefined ||
      input.biddingDurationMinutes === ""
        ? 1440
        : Number(input.biddingDurationMinutes);
    if (
      !Number.isSafeInteger(durationMinutes) ||
      durationMinutes < 2 ||
      durationMinutes > 10080
    ) {
      throw new BadRequestException(
        "Bidding duration must be between 2 minutes and 7 days (10,080 minutes).",
      );
    }

    return this.db.transaction(async (manager) => {
      const repo = manager.getRepository(MarketPost);
      const post = await repo.findOne({
        where: { id: str(input.id, 40), removed: false },
        lock: { mode: "pessimistic_write" },
      });
      if (!post) throw new NotFoundException("Notes request could not be found.");
      const data = post.data;
      if (this.resolvedStatus(data) === "published") {
        throw new BadRequestException("These notes are already published.");
      }
      const requesters = this.requesterList(data);
      const threshold = this.resolvedThreshold(data);
      if (requesters.length < threshold) {
        throw new BadRequestException(
          `Teachers can upload notes only after ${threshold} students request the topic (currently ${requesters.length}/${threshold}).`,
        );
      }

      const description = str(input.body, 4000, false);
      if (description) data.body = description;
      data.status = "published";
      data.teacherId = teacher.id;
      data.teacherName = teacher.name;
      data.notesContent = notesContent || undefined;
      if (file) {
        data.file = file;
        data.filename = filename;
      }
      data.startingBid = startingBid;
      data.biddingDurationMinutes = durationMinutes;
      data.publishedAt = Date.now();
      data.ends = Date.now() + durationMinutes * 60_000;
      data.bid = 0;
      data.bidder = undefined;
      data.bidderName = undefined;
      data.bids = [];
      if (!data.thresholdReachedAt) data.thresholdReachedAt = Date.now();

      await repo.save(post);
      return {
        ok: true,
        id: post.id,
        status: "published",
        ends: data.ends,
      };
    });
  }

  /** Allow the publishing teacher to finalize bidding when needed (e.g. live review). */
  async closeBidding(teacher: Account, input: Record<string, unknown>) {
    return this.db.transaction(async (manager) => {
      const repo = manager.getRepository(MarketPost);
      const post = await repo.findOne({
        where: { id: str(input.id, 40), removed: false },
        lock: { mode: "pessimistic_write" },
      });
      if (!post) throw new NotFoundException("Notes auction could not be found.");
      const data = post.data;
      if (this.resolvedStatus(data) !== "published") {
        throw new BadRequestException("Bidding has not started for this topic.");
      }
      if (data.teacherId && data.teacherId !== teacher.id) {
        throw new ForbiddenException(
          "Only the teacher who published these notes can close bidding.",
        );
      }
      if (data.ends > Date.now()) {
        data.ends = Date.now();
        await repo.save(post);
      }
      return {
        ok: true,
        winner: data.bidderName || null,
        winningBid: data.bid,
      };
    });
  }

  /** Legacy endpoint kept intact — creates a notes request topic. */
  async post(account: Account, input: Record<string, unknown>) {
    return this.requestTopic(account, input);
  }

  async react(
    account: Account,
    action: string,
    input: Record<string, unknown>,
  ) {
    if (action === "vote") {
      return this.toggleRequest(account, input);
    }

    return this.db.transaction(async (manager) => {
      const repo = manager.getRepository(MarketPost);
      const post = await repo.findOne({
        where: { id: str(input.id, 40), removed: false },
        lock: { mode: "pessimistic_write" },
      });
      if (!post) throw new NotFoundException("Notes are no longer available.");
      const data = post.data;
      const status = this.resolvedStatus(data);

      if (action === "bid") {
        const bid = Number(input.bid);
        const minRequired = Math.max(data.startingBid || 1, data.bid + 1);
        if (
          status !== "published" ||
          !data.ends ||
          data.ends <= Date.now() ||
          this.sellerId(post) === account.id ||
          !Number.isSafeInteger(bid) ||
          bid < minRequired ||
          bid > 1000000
        ) {
          throw new BadRequestException(
            `Enter a whole-taka bid of at least ৳${minRequired} while bidding is open.`,
          );
        }
        data.bid = bid;
        data.bidder = account.id;
        data.bidderName = account.name;
        if (!Array.isArray(data.bids)) data.bids = [];
        data.bids.push({
          bidderId: account.id,
          bidderName: account.name,
          amount: bid,
          placedAt: Date.now(),
        });
      } else if (action === "comment") {
        if (data.comments.length >= 250)
          throw new BadRequestException(
            "This thread has reached its comment limit.",
          );
        data.comments.push(account.name + ": " + str(input.message, 1500));
      } else if (action === "report") {
        if (!data.reports.includes(account.id)) data.reports.push(account.id);
      } else if (action === "dispute") {
        if (data.bidder !== account.id && this.sellerId(post) !== account.id)
          throw new ForbiddenException();
        data.dispute = str(input.message, 1000);
      } else if (action === "checkout") {
        if (
          status !== "published" ||
          !data.ends ||
          data.ends > Date.now() ||
          data.bidder !== account.id ||
          data.payment?.status === "paid"
        )
          throw new ForbiddenException(
            "Only the winning bidder can pay once the bidding period ends.",
          );
        if (data.payment && data.payment.provider === "bkash") {
          const statusRes = await this.gateway.status(data.payment.id);
          if (statusRes.transactionStatus === "Completed") {
            this.verifyBkashPayment(post, statusRes);
            await repo.save(post);
            return { paid: true };
          }
          if (
            !["Cancelled", "Failed", "Expired"].includes(
              statusRes.transactionStatus,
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
        data.payment = {
          ...payment,
          invoice,
          provider: "bkash",
          status: "pending",
        };
        await repo.save(post);
        return { url: payment.url };
      } else throw new NotFoundException();
      await repo.save(post);
      return { ok: true };
    });
  }

  /** Feature 3: Load payment page details — strictly for the winning bidder after bidding ends. */
  async paymentDetails(account: Account, id: string) {
    const post = await this.db
      .getRepository(MarketPost)
      .findOneBy({ id: str(id, 40), removed: false });
    if (!post) throw new NotFoundException("Notes auction could not be found.");
    const data = post.data;
    const status = this.resolvedStatus(data);
    if (status !== "published" || !data.ends) {
      throw new BadRequestException("These notes are not open for purchase.");
    }
    const biddingEnded = data.ends <= Date.now();
    const isWinner = data.bidder === account.id;
    const isSeller = this.sellerId(post) === account.id;
    if (!isWinner && !isSeller) {
      throw new ForbiddenException(
        "Only the highest bidder who won this auction can access the payment page.",
      );
    }
    const paid = data.payment?.status === "paid";
    const canDownload = isSeller || (isWinner && biddingEnded && paid);
    return {
      id: post.id,
      title: data.title,
      subject: data.subject,
      body: data.body,
      teacherName: data.teacherName || data.author,
      winningBid: data.bid,
      currency: "BDT",
      winnerName: data.bidderName || account.name,
      biddingEnded,
      ends: data.ends,
      isWinner,
      paid,
      paymentStatus: data.payment?.status || "unpaid",
      paymentMethod: data.payment?.method,
      transactionId: data.payment?.transaction,
      invoice: data.payment?.invoice,
      paidAt: data.payment?.paidAt,
      gatewayMode: this.sslcommerz.isConfigured()
        ? "sslcommerz"
        : "sslcommerz_sandbox",
      bkashMode: this.gateway.isConfigured() ? "bkash" : "bkash_sandbox",
      notesContent: canDownload ? data.notesContent : undefined,
      file: canDownload ? data.file : undefined,
      filename: data.filename,
    };
  }

  /** Feature 3: Initiate SSLCommerz payment for the winning bidder. */
  async initiateSslCommerz(account: Account, input: Record<string, unknown>) {
    const id = str(input.id, 40);
    return this.db.transaction(async (manager) => {
      const repo = manager.getRepository(MarketPost);
      const post = await repo.findOne({
        where: { id, removed: false },
        lock: { mode: "pessimistic_write" },
      });
      if (!post) throw new NotFoundException("Notes auction could not be found.");
      const data = post.data;
      if (
        this.resolvedStatus(data) !== "published" ||
        !data.ends ||
        data.ends > Date.now()
      ) {
        throw new BadRequestException(
          "Payment is available only after the bidding period ends.",
        );
      }
      if (data.bidder !== account.id || data.bid <= 0) {
        throw new ForbiddenException(
          "Only the highest bidder can purchase these notes.",
        );
      }
      if (data.payment?.status === "paid") {
        return {
          paid: true,
          transactionId: data.payment.transaction,
        };
      }

      const tranId = `SB-${randomUUID().replace(/-/g, "").slice(0, 14).toUpperCase()}`;

      if (this.sslcommerz.isConfigured()) {
        const session = await this.sslcommerz.initiate({
          postId: post.id,
          tranId,
          amount: data.bid,
          customerName: account.name,
          customerEmail: account.email,
          productName: data.title,
          subject: data.subject,
        });
        data.payment = {
          id: session.sessionKey || tranId,
          invoice: tranId,
          provider: "sslcommerz",
          status: "pending",
          url: session.gatewayUrl,
        };
        await repo.save(post);
        return {
          mode: "sslcommerz",
          url: session.gatewayUrl,
          tranId,
          amount: data.bid,
        };
      }

      // Built-in SSLCommerz Bangladesh Sandbox Checkout mode when live merchant keys are not configured.
      data.payment = {
        id: tranId,
        invoice: tranId,
        provider: "sslcommerz_sandbox",
        status: "pending",
        url: "",
      };
      await repo.save(post);
      return {
        mode: "sslcommerz_sandbox",
        tranId,
        invoice: tranId,
        amount: data.bid,
        currency: "BDT",
      };
    });
  }

  /** Feature 3: Verify & complete SSLCommerz Sandbox payment and unlock notes. */
  async confirmSslCommerzSandbox(
    account: Account,
    input: Record<string, unknown>,
  ) {
    const id = str(input.id, 40);
    const tranId = str(input.tranId, 60);
    const method = str(input.method, 50);
    const allowedMethods = [
      "bKash",
      "Nagad",
      "Rocket",
      "Upay",
      "Visa / Mastercard",
      "DBBL Nexus",
    ];
    if (!allowedMethods.includes(method)) {
      throw new BadRequestException("Select a supported Bangladesh payment method.");
    }
    const accountRef = str(input.accountRef, 40);
    if (accountRef.replace(/\D/g, "").length < 4) {
      throw new BadRequestException(
        "Enter a valid mobile wallet number or card last digits.",
      );
    }

    return this.db.transaction(async (manager) => {
      const repo = manager.getRepository(MarketPost);
      const post = await repo.findOne({
        where: { id, removed: false },
        lock: { mode: "pessimistic_write" },
      });
      if (!post) throw new NotFoundException("Notes auction could not be found.");
      const data = post.data;
      if (
        this.resolvedStatus(data) !== "published" ||
        !data.ends ||
        data.ends > Date.now() ||
        data.bidder !== account.id
      ) {
        throw new ForbiddenException(
          "Only the winning bidder can complete payment for this auction.",
        );
      }
      if (data.payment?.status === "paid") {
        return {
          paid: true,
          transactionId: data.payment.transaction,
          method: data.payment.method,
        };
      }
      if (
        !data.payment ||
        data.payment.provider !== "sslcommerz_sandbox" ||
        data.payment.invoice !== tranId
      ) {
        throw new ConflictException(
          "Payment session expired or did not match. Start checkout again.",
        );
      }

      const receipt = `SSLCZ-${randomUUID().replace(/-/g, "").slice(0, 10).toUpperCase()}`;
      data.payment = {
        ...data.payment,
        status: "paid",
        method: `SSLCommerz · ${method}`,
        transaction: receipt,
        paidAt: Date.now(),
      };
      await repo.save(post);
      return {
        paid: true,
        transactionId: receipt,
        method: data.payment.method,
        paidAt: data.payment.paidAt,
      };
    });
  }

  /** Feature 3 (bKash): Initiate direct bKash Tokenized Checkout (or bKash Sandbox flow). */
  async initiateBkash(account: Account, input: Record<string, unknown>) {
    const id = str(input.id, 40);
    return this.db.transaction(async (manager) => {
      const repo = manager.getRepository(MarketPost);
      const post = await repo.findOne({
        where: { id, removed: false },
        lock: { mode: "pessimistic_write" },
      });
      if (!post) throw new NotFoundException("Notes auction could not be found.");
      const data = post.data;
      if (
        this.resolvedStatus(data) !== "published" ||
        !data.ends ||
        data.ends > Date.now()
      ) {
        throw new BadRequestException(
          "Payment is available only after the bidding period ends.",
        );
      }
      if (data.bidder !== account.id || data.bid <= 0) {
        throw new ForbiddenException(
          "Only the highest bidder can purchase these notes.",
        );
      }
      if (data.payment?.status === "paid") {
        return {
          paid: true,
          transactionId: data.payment.transaction,
        };
      }

      const invoice = randomUUID().replace(/-/g, "").slice(0, 20);
      if (this.gateway.isConfigured()) {
        if (data.payment && data.payment.provider === "bkash") {
          const statusRes = await this.gateway.status(data.payment.id);
          if (statusRes.transactionStatus === "Completed") {
            this.verifyBkashPayment(post, statusRes);
            await repo.save(post);
            return { paid: true, transactionId: data.payment.transaction };
          }
          if (
            !["Cancelled", "Failed", "Expired"].includes(
              statusRes.transactionStatus,
            )
          ) {
            return {
              mode: "bkash",
              url: data.payment.url,
              paymentId: data.payment.id,
            };
          }
        }
        const payment = await this.gateway.create(
          post.id,
          invoice,
          data.bid,
          account.id,
          "market",
        );
        data.payment = {
          ...payment,
          invoice,
          provider: "bkash",
          method: "bKash Payment Gateway",
          status: "pending",
        };
        await repo.save(post);
        return {
          mode: "bkash",
          url: payment.url,
          paymentId: payment.id,
          amount: data.bid,
        };
      }

      const paymentId = `BKASH-${randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase()}`;
      data.payment = {
        id: paymentId,
        invoice,
        provider: "bkash_sandbox",
        method: "bKash Payment Gateway",
        status: "pending",
        url: "",
      };
      await repo.save(post);
      return {
        mode: "bkash_sandbox",
        paymentId,
        invoice,
        amount: data.bid,
        currency: "BDT",
      };
    });
  }

  /** Feature 3 (bKash): Confirm bKash Sandbox wallet + OTP + PIN checkout and unlock notes. */
  async confirmBkashSandbox(
    account: Account,
    input: Record<string, unknown>,
  ) {
    const id = str(input.id, 40);
    const paymentId = str(input.paymentId, 60);
    const wallet = str(input.wallet, 20).replace(/^\+?88(?=01)/, "");
    const otp = str(input.otp, 10);
    const pin = str(input.pin, 10);

    if (!/^01[3-9][0-9]{8}$/.test(wallet)) {
      throw new BadRequestException(
        "Enter a valid 11-digit Bangladesh bKash wallet number (e.g., 017XXXXXXXX).",
      );
    }
    if (!/^[0-9]{6}$/.test(otp)) {
      throw new BadRequestException("Enter the 6-digit bKash verification OTP.");
    }
    if (!/^[0-9]{4,5}$/.test(pin)) {
      throw new BadRequestException("Enter your 4- or 5-digit bKash PIN.");
    }

    return this.db.transaction(async (manager) => {
      const repo = manager.getRepository(MarketPost);
      const post = await repo.findOne({
        where: { id, removed: false },
        lock: { mode: "pessimistic_write" },
      });
      if (!post) throw new NotFoundException("Notes auction could not be found.");
      const data = post.data;
      if (
        this.resolvedStatus(data) !== "published" ||
        !data.ends ||
        data.ends > Date.now() ||
        data.bidder !== account.id
      ) {
        throw new ForbiddenException(
          "Only the winning bidder can complete bKash payment for this auction.",
        );
      }
      if (data.payment?.status === "paid") {
        return {
          paid: true,
          transactionId: data.payment.transaction,
          method: data.payment.method,
        };
      }
      if (
        !data.payment ||
        data.payment.provider !== "bkash_sandbox" ||
        data.payment.id !== paymentId
      ) {
        throw new ConflictException(
          "bKash payment session expired or did not match. Start checkout again.",
        );
      }

      const trxId = `BKS${randomUUID().replace(/-/g, "").slice(0, 9).toUpperCase()}`;
      data.payment = {
        ...data.payment,
        status: "paid",
        method: `bKash (${wallet.slice(0, 3)}••••${wallet.slice(-4)})`,
        transaction: trxId,
        paidAt: Date.now(),
      };
      await repo.save(post);
      return {
        paid: true,
        transactionId: trxId,
        method: data.payment.method,
        paidAt: data.payment.paidAt,
      };
    });
  }

  /** Feature 3: Handle real SSLCommerz success / IPN callback and validate via SSLCommerz API. */
  async sslCommerzCallback(
    id: string,
    outcome: "success" | "fail" | "cancel" | "ipn",
    payload: Record<string, unknown>,
  ) {
    return this.db.transaction(async (manager) => {
      const repo = manager.getRepository(MarketPost);
      const post = await repo.findOne({
        where: { id },
        lock: { mode: "pessimistic_write" },
      });
      const payment = post?.data.payment;
      if (!post || !payment) return "mismatch";
      if (payment.status === "paid") return "paid";

      if (outcome === "fail" || outcome === "cancel") {
        payment.status = outcome === "fail" ? "failed" : "cancelled";
        await repo.save(post);
        return outcome;
      }

      const valId = typeof payload.val_id === "string" ? payload.val_id : "";
      const tranId = typeof payload.tran_id === "string" ? payload.tran_id : "";
      if (!valId || (tranId && tranId !== payment.invoice)) {
        return "mismatch";
      }

      const validated = await this.sslcommerz.validate(valId);
      if (
        !["VALID", "VALIDATED"].includes(validated.status) ||
        validated.tran_id !== payment.invoice ||
        Math.round(Number(validated.amount)) !== post.data.bid ||
        validated.currency !== "BDT"
      ) {
        throw new ConflictException(
          "SSLCommerz payment details could not be verified.",
        );
      }

      payment.status = "paid";
      payment.valId = validated.val_id || valId;
      payment.transaction = validated.bank_tran_id || validated.val_id || valId;
      payment.method = validated.card_type
        ? `SSLCommerz · ${validated.card_type}`
        : "SSLCommerz";
      payment.paidAt = Date.now();
      await repo.save(post);
      return "paid";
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
      if (status !== "success") {
        payment.status = status === "cancel" || status === "cancelled" ? "cancelled" : "failed";
        await repo.save(post);
        return payment.status;
      }
      const result = await this.gateway.complete(paymentID);
      this.verifyBkashPayment(post, result);
      await repo.save(post);
      return "paid";
    });
  }

  private verifyBkashPayment(post: MarketPost, result: Record<string, unknown>) {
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
    payment.paidAt = Date.now();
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
        this.sellerId(post) !== account.id ||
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

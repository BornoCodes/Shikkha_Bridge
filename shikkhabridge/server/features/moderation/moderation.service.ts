import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import { DataSource } from "typeorm";
import { Account } from "../accounts/accounts.model";
import { Workspace } from "../workspace/workspace.model";
import { MarketPost, Payout } from "../marketplace/marketplace.model";
import { Course } from "../lessons/lessons.model";
import { Report } from "./moderation.model";
import { ConsultationSlot } from "../tutoring/tutoring.model";
import { WalletMovement } from "../trading/trading.model";

import { LessonMaterials } from "../lessons/lesson-materials";
import { MarketplaceService } from "../marketplace/marketplace.service";

@Injectable()
export class ModerationService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly marketplace: MarketplaceService,
    private readonly materials: LessonMaterials,
  ) {}
  async admin() {
    const users = await this.db.getRepository(Account).find();
    const workspaces = await this.db.getRepository(Workspace).find();
    const posts = await this.db
      .getRepository(MarketPost)
      .findBy({ removed: false });
    const reports = await this.db.getRepository(Report).find();
    // Credits in circulation: money the ledger took in from the gateway minus what was paid back out.
    const ledger = await this.db
      .getRepository(WalletMovement)
      .createQueryBuilder("move")
      .select(
        "COALESCE(SUM(CASE WHEN move.debit = 'gateway' THEN move.amount ELSE 0 END), 0) - COALESCE(SUM(CASE WHEN move.credit = 'gateway' THEN move.amount ELSE 0 END), 0)",
        "circulation",
      )
      .getRawOne<{ circulation: string }>();
    return {
      users: users.length,
      credits: Number(ledger?.circulation ?? 0),
      sessions: await this.db
        .getRepository(ConsultationSlot)
        .createQueryBuilder("slot")
        .where("slot.student IS NOT NULL")
        .getCount(),
      payouts: (await this.db.getRepository(Payout).find()).map((payout) => ({
        id: payout.id,
        amount: payout.amount,
        status: payout.status,
        destination: "••••" + payout.destination.slice(-4),
        seller: users.find((user) => user.id === payout.seller)?.name,
      })),
      activeBids: posts
        .filter((post) => post.data.ends > Date.now())
        .reduce((sum, post) => sum + post.data.bid, 0),
      teachers: users
        .filter((a) => a.role === "teacher" && !a.approved)
        .map((a) => ({ id: a.id, name: a.name })),
      reports: [
        ...reports,
        ...posts
          .filter((p) => p.data.reports.length)
          .map((p) => ({ id: p.id, kind: "notes", title: p.data.title })),
      ],
      disputes: posts
        .filter((p) => p.data.dispute)
        .map((p) => ({
          id: p.id,
          title: p.data.title + ": " + p.data.dispute,
        })),
      feedback: workspaces.flatMap((w) =>
        (w.data.feedback || []).map((item: any) => ({
          teacher: item.teacher,
          message: item.message,
          author: item.anonymous
            ? "Anonymous"
            : users.find((a) => a.id === w.id)?.name || "Student",
        })),
      ),
    };
  }
  async moderate(action: string, id: string) {
    if (action === "disburse") return this.marketplace.disburse(id);
    if (action === "approve") {
      await this.db
        .getRepository(Account)
        .update({ id, role: "teacher" }, { approved: true });
      return { ok: true };
    }
    const post = await this.db.getRepository(MarketPost).findOneBy({ id });
    if (action === "remove") {
      if (post)
        await this.db.getRepository(MarketPost).update(id, { removed: true });
      else {
        await this.db.transaction(async (manager) => {
          await manager.getRepository(Course).update(id, { removed: true });
          await manager.getRepository(Report).delete(id);
          await this.materials.cancel(manager, id);
        });
      }
    } else if (action === "dismiss") {
      if (post) {
        post.data.reports = [];
        await this.db.getRepository(MarketPost).save(post);
      } else await this.db.getRepository(Report).delete(id);
    } else if (action === "resolve" && post) {
      delete post.data.dispute;
      await this.db.getRepository(MarketPost).save(post);
    } else throw new NotFoundException();
    return { ok: true };
  }
}

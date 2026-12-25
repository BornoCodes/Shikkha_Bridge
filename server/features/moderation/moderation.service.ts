import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import { DataSource } from "typeorm";
import { Account } from "../accounts/accounts.model";
import { Workspace } from "../workspace/workspace.model";
import { MarketPost, Payout } from "../marketplace/marketplace.model";
import { Course } from "../lessons/lessons.model";
import { Report } from "./moderation.model";
import { ConsultationSlot } from "../tutoring/tutoring.model";

import { MarketplaceService } from "../marketplace/marketplace.service";

@Injectable()
export class ModerationService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly marketplace: MarketplaceService,
  ) {}
  async admin() {
    const users = await this.db.getRepository(Account).find();
    const workspaces = await this.db.getRepository(Workspace).find();
    const posts = await this.db
      .getRepository(MarketPost)
      .findBy({ removed: false });
    const reports = await this.db.getRepository(Report).find();
    return {
      users: users.length,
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
        .filter((post) => (post.data.ends || 0) > Date.now())
        .reduce((sum, post) => sum + (Number(post.data.bid) || 0), 0),
      teachers: users
        .filter((a) => a.role === "teacher" && !a.approved)
        .map((a) => ({ id: a.id, name: a.name })),
      reports: [
        ...reports,
        ...posts
          .filter((p) => (p.data.reports || []).length > 0)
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
        await this.db.getRepository(Course).update(id, { removed: true });
        await this.db.getRepository(Report).delete(id);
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

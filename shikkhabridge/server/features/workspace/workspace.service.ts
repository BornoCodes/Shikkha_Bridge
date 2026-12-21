import { BadRequestException, Injectable } from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import { DataSource } from "typeorm";
import { Account } from "../accounts/accounts.model";
import { Workspace } from "./workspace.model";

@Injectable()
export class WorkspaceService {
  constructor(@InjectDataSource() private readonly db: DataSource) {}
  async workspace(account: Account) {
    return (
      (await this.db.getRepository(Workspace).findOneBy({ id: account.id }))
        ?.data ?? null
    );
  }
  async save(account: Account, body: Record<string, any>) {
    const arrays = [
      "attempts",
      "attemptHistory",
      "schedule",
      "watched",
      "bookings",
      "feedback",
      "attendance",
      "flags",
    ];
    const objects = [
      "submissions",
      "summaries",
      "assignmentDrafts",
      "videoCompletions",
      "lessonPositions",
    ];
    const values: Record<string, any> = {};
    for (const key of arrays) {
      if (body[key] !== undefined && !Array.isArray(body[key]))
        throw new BadRequestException("Invalid workspace data.");
      if (key === "attemptHistory" && body[key] === undefined) continue;
      values[key] = body[key] || [];
    }
    for (const key of objects) {
      if (
        body[key] !== undefined &&
        (!body[key] ||
          typeof body[key] !== "object" ||
          Array.isArray(body[key]))
      )
        throw new BadRequestException("Invalid workspace data.");
      values[key] = body[key] || {};
    }
    await this.db
      .getRepository(Workspace)
      .save({ id: account.id, data: values });
    return { ok: true };
  }
}

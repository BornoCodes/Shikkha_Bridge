import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import { DataSource, EntityManager, In, IsNull } from "typeorm";
import { Account } from "../accounts/accounts.model";
import {
  addDays,
  clock,
  dayKey,
  MINUTE,
  timeZone,
  today,
  wallTime,
  weekday,
} from "./academic-time";
import { StudyPlan, StudySession, StudyStatus } from "./academics.model";
import {
  bounded,
  Input,
  makeSchedule,
  option,
  overlaps,
  readPreferences,
  readWeek,
} from "./schedule-rules";

@Injectable()
export class StudyPlannerService {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  private active(manager: EntityManager, ownerId: string) {
    return manager.findOneBy(StudyPlan, { ownerId, archivedAt: IsNull() });
  }

  private sessions(manager: EntityManager, ownerId: string) {
    return manager
      .getRepository(StudySession)
      .createQueryBuilder("session")
      .innerJoin("session.plan", "plan")
      .where("plan.ownerId = :ownerId", { ownerId });
  }

  private weekSessions(manager: EntityManager, ownerId: string, week: string) {
    return this.sessions(manager, ownerId)
      .andWhere("session.date >= :week AND session.date < :end", {
        week,
        end: addDays(week, 7),
      })
      .orderBy("session.startsAt", "ASC")
      .getMany();
  }

  private planView(plan: StudyPlan | null) {
    return plan
      ? { id: plan.id, version: plan.version, preferences: plan.preferences }
      : null;
  }

  private async lockOwner(manager: EntityManager, ownerId: string) {
    await manager.getRepository(Account).findOneOrFail({
      where: { id: ownerId },
      lock: { mode: "pessimistic_write" },
    });
  }

  async get(ownerId: string, query: Input) {
    const manager = this.db.manager;
    const plan = await this.active(manager, ownerId);
    const now = new Date();
    const zone =
      plan?.preferences.timezone ?? timeZone(query.timezone ?? "UTC");
    const date = today(zone, now);
    const currentWeek = addDays(date, -weekday(date));
    const week = query.week
      ? readWeek(query.week, zone, now, false)
      : currentWeek;
    const sessions = await this.weekSessions(manager, ownerId, week);
    return {
      plan: this.planView(plan),
      sessions,
      week,
      today: date,
      currentWeek,
      timezone: zone,
    };
  }

  private async proposal(
    manager: EntityManager,
    ownerId: string,
    input: Input,
    at: Date,
  ) {
    const preferences = readPreferences(input.preferences);
    const week = readWeek(input.week, preferences.timezone, at, true);
    const variant = input.variant;
    if (!bounded(variant, 0, 1000000))
      throw new BadRequestException("Generate the timetable again.");
    const plan = await this.active(manager, ownerId);
    if (plan && plan.preferences.timezone !== preferences.timezone)
      throw new BadRequestException(
        "Use the saved plan’s time zone when changing its preferences.",
      );
    const previous = await this.weekSessions(manager, ownerId, week);
    const replace = previous.filter(
      (session) =>
        session.planId === plan?.id &&
        session.status === "scheduled" &&
        session.startsAt > at,
    );
    const replaceIds = new Set(replace.map((session) => session.id));
    const nearby = await this.sessions(manager, ownerId)
      .andWhere(
        "session.startsAt >= :from AND session.startsAt < :to AND session.status != 'skipped'",
        {
          from: new Date(addDays(week, -2) + "T00:00:00Z"),
          to: new Date(addDays(week, 9) + "T00:00:00Z"),
        },
      )
      .getMany();
    const occupied = nearby.filter((session) => !replaceIds.has(session.id));
    const sessions = makeSchedule(
      preferences,
      week,
      variant as number,
      occupied,
      at,
    );
    return { plan, replace, sessions, preferences, week, variant };
  }

  async preview(ownerId: string, input: Input) {
    const at = new Date();
    const result = await this.proposal(this.db.manager, ownerId, input, at);
    const { plan, replace, ...preview } = result;
    return {
      ...preview,
      at,
      planId: plan?.id ?? null,
      version: plan?.version ?? 0,
    };
  }

  async save(ownerId: string, input: Input) {
    const at = new Date(typeof input.at === "string" ? input.at : "");
    const now = new Date();
    if (
      !Number.isFinite(at.getTime()) ||
      at > now ||
      now.getTime() - at.getTime() > 15 * MINUTE
    )
      throw new ConflictException(
        "The preview expired. Generate it again before saving.",
      );
    return this.db.transaction("READ COMMITTED", async (manager) => {
      await this.lockOwner(manager, ownerId);
      const result = await this.proposal(manager, ownerId, input, at);
      const plan = result.plan;
      if (
        (plan?.id ?? null) !== input.planId ||
        (plan?.version ?? 0) !== input.version ||
        result.sessions.some((session) => session.startsAt <= now)
      )
        throw new ConflictException(
          "The timetable changed. Generate a fresh preview before saving.",
        );
      const record = await manager.save(StudyPlan, {
        id: plan?.id,
        ownerId,
        archivedAt: null,
        preferences: result.preferences,
        version: (plan?.version ?? 0) + 1,
      });
      if (result.replace.length)
        await manager.delete(StudySession, {
          id: In(result.replace.map((session) => session.id)),
        });
      await manager.insert(
        StudySession,
        result.sessions.map((session) => ({ ...session, planId: record.id })),
      );
      return { ok: true };
    });
  }

  async archive(ownerId: string) {
    return this.db.transaction("READ COMMITTED", async (manager) => {
      await this.lockOwner(manager, ownerId);
      const plan = await this.active(manager, ownerId);
      if (!plan) throw new NotFoundException("Study plan not found.");
      await manager.update(StudyPlan, plan.id, { archivedAt: new Date() });
      await manager.delete(StudySession, {
        planId: plan.id,
        status: In(["scheduled", "ongoing"]),
      });
      return { ok: true };
    });
  }

  async updateSession(ownerId: string, id: string, input: Input) {
    const action = option(
      input.action,
      ["start", "complete", "skip", "reschedule"],
      "Choose a session action.",
    );
    return this.db.transaction("READ COMMITTED", async (manager) => {
      await this.lockOwner(manager, ownerId);
      const session = await this.sessions(manager, ownerId)
        .andWhere("session.id = :id AND plan.archivedAt IS NULL", { id })
        .getOne();
      if (!session) throw new NotFoundException("Study session not found.");
      if (session.status === "completed" || session.status === "skipped") {
        if (
          (session.status === "completed" && action === "complete") ||
          (session.status === "skipped" && action === "skip")
        )
          return { ok: true };
        throw new ConflictException("This session is already in your history.");
      }
      const updates: Partial<StudySession> = {};
      if (action === "reschedule") {
        const date = dayKey(input.date),
          time = clock(input.time);
        const startsAt = wallTime(date, time, session.timezone);
        const [hours, minutes] = time.split(":").map(Number);
        const now = new Date();
        if (
          startsAt <= now ||
          startsAt.getTime() - now.getTime() > 364 * 24 * 60 * MINUTE ||
          hours * 60 + minutes + session.minutes > 1440
        )
          throw new BadRequestException(
            "Choose a future time that fits the session before midnight.",
          );
        const other = await this.sessions(manager, ownerId)
          .andWhere("session.id != :id AND session.status != 'skipped'", { id })
          .andWhere("session.startsAt >= :from AND session.startsAt < :to", {
            from: new Date(startsAt.getTime() - 240 * MINUTE),
            to: new Date(startsAt.getTime() + session.minutes * MINUTE),
          })
          .getMany();
        if (other.some((block) => overlaps(startsAt, session.minutes, block)))
          throw new ConflictException(
            "This session overlaps another study session.",
          );
        Object.assign(updates, { date, startsAt, status: "scheduled" });
      } else {
        const status: StudyStatus =
          action === "start"
            ? "ongoing"
            : action === "complete"
              ? "completed"
              : "skipped";
        updates.status = status;
        if (status === "completed") updates.completedAt = new Date();
      }
      await manager.update(StudySession, id, updates);
      await manager.increment(StudyPlan, { id: session.planId }, "version", 1);
      return { ok: true };
    });
  }
}

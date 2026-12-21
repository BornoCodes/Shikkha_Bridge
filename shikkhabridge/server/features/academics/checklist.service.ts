import {
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import {
  DataSource,
  EntityManager,
  In,
  IsNull,
  LessThanOrEqual,
  Not,
} from "typeorm";
import { str } from "../../shared/fields";
import {
  addDays,
  clock,
  dayKey,
  reminderTime,
  timeZone,
  today,
  wallTime,
} from "./academic-time";
import {
  AcademicReminder,
  AcademicTask,
  taskStatuses,
  taskTypes,
} from "./academics.model";
import { Input, option } from "./schedule-rules";

function reminderWindows(
  task: Pick<AcademicTask, "dueDate" | "dueTime" | "timezone">,
) {
  const { dueDate, dueTime, timezone } = task;
  return [3, 1, 0].map((stage) => ({
    stage,
    at: reminderTime(
      addDays(dueDate, -stage),
      stage === 0 ? (dueTime < "08:00" ? dueTime : "08:00") : dueTime,
      timezone,
    ),
  }));
}

@Injectable()
export class ChecklistService implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private running = false;
  private readonly logger = new Logger(ChecklistService.name);

  constructor(@InjectDataSource() private readonly db: DataSource) {}

  onModuleInit() {
    this.timer = setInterval(() => void this.sweep(), 60_000);
    this.timer.unref();
  }
  onModuleDestroy() {
    clearInterval(this.timer);
  }

  private view(task: AcademicTask) {
    const { ownerId, nextReminderAt, ...visible } = task;
    return visible;
  }

  list(ownerId: string) {
    return this.db.manager
      .find(AcademicTask, {
        where: { ownerId },
        order: { dueAt: "ASC", createdAt: "DESC" },
      })
      .then((tasks) => tasks.map((task) => this.view(task)));
  }

  private fields(input: Input) {
    const title = str(input.title, 120),
      subject = str(input.subject, 120);
    const type = option(input.type, taskTypes, "Choose a valid task type.");
    const description = str(input.description, 2000, false);
    const dueDate = dayKey(input.dueDate),
      dueTime = clock(input.dueTime),
      timezone = timeZone(input.timezone);
    return {
      title,
      subject,
      type,
      description,
      dueDate,
      dueTime,
      timezone,
      dueAt: wallTime(dueDate, dueTime, timezone),
    };
  }

  private async locked(manager: EntityManager, id: string, ownerId?: string) {
    return manager.findOne(AcademicTask, {
      where: ownerId ? { id, ownerId } : { id },
      lock: { mode: "pessimistic_write" },
    });
  }

  private async scheduleReminder(
    manager: EntityManager,
    task: AcademicTask,
    now: Date,
  ) {
    if (
      task.status === "complete" ||
      today(task.timezone, now) > task.dueDate
    ) {
      task.nextReminderAt = null;
      return;
    }
    const windows = reminderWindows(task);
    const reached = windows.filter((window) => window.at <= now).at(-1);
    if (reached) {
      await manager
        .getRepository(AcademicReminder)
        .createQueryBuilder()
        .insert()
        .values({ taskId: task.id, stage: reached.stage })
        .orIgnore()
        .execute();
    }
    task.nextReminderAt = windows.find((window) => window.at > now)?.at ?? null;
  }

  async create(ownerId: string, input: Input) {
    const fields = this.fields(input);
    return this.db.transaction(async (manager) => {
      const task = await manager.save(AcademicTask, {
        ...fields,
        ownerId,
        status: "not-started",
        nextReminderAt: null,
      });
      await this.scheduleReminder(manager, task, new Date());
      await manager.save(AcademicTask, task);
      return this.view(task);
    });
  }

  async edit(ownerId: string, id: string, input: Input) {
    const fields = this.fields(input);
    return this.db.transaction(async (manager) => {
      const task = await this.locked(manager, id, ownerId);
      if (!task) throw new NotFoundException("Checklist task not found.");
      const deadlineChanged =
        fields.dueAt.getTime() !== task.dueAt.getTime() ||
        fields.timezone !== task.timezone;
      Object.assign(task, fields);
      if (deadlineChanged)
        await manager.delete(AcademicReminder, { taskId: id });
      await this.scheduleReminder(manager, task, new Date());
      await manager.save(AcademicTask, task);
      return this.view(task);
    });
  }

  async status(ownerId: string, id: string, input: Input) {
    const status = option(
      input.status,
      taskStatuses,
      "Choose a valid checklist status.",
    );
    return this.db.transaction(async (manager) => {
      const task = await this.locked(manager, id, ownerId);
      if (!task) throw new NotFoundException("Checklist task not found.");
      task.status = status;
      const now = new Date();
      if (status === "complete") {
        task.completedAt ??= now;
        await manager.update(
          AcademicReminder,
          { taskId: id, readAt: IsNull() },
          { readAt: now },
        );
      }
      await this.scheduleReminder(manager, task, now);
      await manager.save(AcademicTask, task);
      return this.view(task);
    });
  }

  async remove(ownerId: string, id: string) {
    const result = await this.db.manager.delete(AcademicTask, { id, ownerId });
    if (!result.affected)
      throw new NotFoundException("Checklist task not found.");
    return { ok: true };
  }

  private due(now: Date, ownerId?: string) {
    return this.db.manager.find(AcademicTask, {
      select: ["id"],
      where: {
        nextReminderAt: LessThanOrEqual(now),
        status: Not("complete"),
        ...(ownerId ? { ownerId } : {}),
      },
      order: { nextReminderAt: "ASC" },
      take: 100,
    });
  }

  private async deliver(id: string, now: Date) {
    await this.db.transaction(async (manager) => {
      const task = await this.locked(manager, id);
      if (!task?.nextReminderAt || task.nextReminderAt > now) return;
      await this.scheduleReminder(manager, task, now);
      await manager.update(AcademicTask, id, {
        nextReminderAt: task.nextReminderAt,
      });
    });
  }

  private async sweep() {
    if (this.running) return;
    this.running = true;
    try {
      const now = new Date();
      for (const task of await this.due(now)) await this.deliver(task.id, now);
    } catch {
      this.logger.error("Academic reminder delivery failed and will retry.");
    } finally {
      this.running = false;
    }
  }

  private reminders(ownerId: string) {
    return this.db
      .getRepository(AcademicReminder)
      .createQueryBuilder("reminder")
      .innerJoinAndSelect("reminder.task", "task")
      .where("task.ownerId = :ownerId AND task.status != 'complete'", {
        ownerId,
      });
  }

  async notifications(ownerId: string) {
    const now = new Date();
    for (const task of await this.due(now, ownerId))
      await this.deliver(task.id, now);
    const query = this.reminders(ownerId);
    const [unread, reminders] = await Promise.all([
      query.clone().andWhere("reminder.readAt IS NULL").getCount(),
      query.orderBy("reminder.createdAt", "DESC").take(40).getMany(),
    ]);
    return {
      unread,
      reminders: reminders.map(({ id, stage, readAt, createdAt, task }) => ({
        id,
        stage,
        readAt,
        createdAt,
        taskId: task.id,
        title: task.title,
        subject: task.subject,
        dueAt: task.dueAt,
        timezone: task.timezone,
      })),
    };
  }

  async read(ownerId: string, id?: string) {
    const pending = this.reminders(ownerId).andWhere("reminder.readAt IS NULL");
    if (id) pending.andWhere("reminder.id = :id", { id });
    // Read-owned IDs are resolved by the task relationship; update only still-unread rows.
    const items = await pending.select(["reminder.id"]).getMany();
    if (items.length)
      await this.db.manager.update(
        AcademicReminder,
        { id: In(items.map((item) => item.id)), readAt: IsNull() },
        { readAt: new Date() },
      );
    return { ok: true };
  }
}

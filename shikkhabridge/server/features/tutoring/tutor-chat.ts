import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import { DataSource, In, LessThan } from "typeorm";
import { Account } from "../accounts/accounts.model";
import { ConsultationSlot, TutorChat, TutorMessage } from "./tutoring.model";
import { str } from "../../shared/fields";

@Injectable()
export class TutorChats {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  async list(account: Account) {
    const accounts = this.db.getRepository(Account);
    const mine = await this.db.getRepository(TutorChat).find({
      where: [{ tutor: account.id }, { student: account.id }],
      order: { updated: "DESC" },
    });
    const peer = (room: TutorChat) =>
      room.tutor === account.id ? room.student : room.tutor;
    const people = await accounts.findBy({ id: In(mine.map(peer)) });
    const names = new Map(people.map((person) => [person.id, person.name]));
    const tutors =
      account.role === "student"
        ? await accounts.find({
            where: { role: "teacher", approved: true },
            select: ["id", "name"],
            order: { name: "ASC" },
          })
        : [];
    return {
      tutors,
      chats: mine.map((room) => ({
        id: room.id,
        name: names.get(peer(room)) ?? "Participant",
        host: room.tutor === account.id,
      })),
    };
  }

  async open(account: Account, input: Record<string, unknown>) {
    let tutor: string;
    let student: string;
    if (account.role === "student" && !input.slot) {
      tutor = str(input.tutor, 36);
      student = account.id;
    } else {
      const slot = await this.db
        .getRepository(ConsultationSlot)
        .findOneBy({ id: str(input.slot, 36) });
      if (
        !slot?.student ||
        (slot.tutor !== account.id && slot.student !== account.id)
      )
        throw new NotFoundException();
      ({ tutor, student } = { tutor: slot.tutor, student: slot.student });
    }
    const approved = await this.db
      .getRepository(Account)
      .existsBy({ id: tutor, role: "teacher", approved: true });
    if (!approved) throw new NotFoundException("This tutor is unavailable.");
    const repo = this.db.getRepository(TutorChat);
    // The unique pair makes repeated requests and simultaneous opens share the same room.
    await repo
      .createQueryBuilder()
      .insert()
      .values({ tutor, student, updated: new Date() })
      .orIgnore()
      .execute();
    const room = await repo.findOneByOrFail({ tutor, student });
    return { id: room.id };
  }

  private async access(account: Account, id: string) {
    const room = await this.db.getRepository(TutorChat).findOneBy([
      { id, tutor: account.id },
      { id, student: account.id },
    ]);
    if (!room) throw new NotFoundException("Chat workspace is unavailable.");
    return room;
  }

  async read(account: Account, id: string, before?: string) {
    const room = await this.access(account, id);
    const boundary = before === undefined ? undefined : Number(before);
    if (
      boundary !== undefined &&
      (!Number.isSafeInteger(boundary) || boundary < 1)
    )
      throw new BadRequestException("Invalid message position.");
    const recent = await this.db.getRepository(TutorMessage).find({
      where: { chat: id, ...(boundary ? { id: LessThan(boundary) } : {}) },
      order: { id: "DESC" },
      take: 51,
    });
    const peer = await this.db.getRepository(Account).findOneBy({
      id: room.tutor === account.id ? room.student : room.tutor,
    });
    return {
      name: peer?.name ?? "Participant",
      host: room.tutor === account.id,
      meetUrl: room.meetUrl,
      more: recent.length > 50,
      messages: recent
        .slice(0, 50)
        .reverse()
        .map((message) => ({
          id: message.id,
          sent: message.sent,
          body: message.body,
          mine: message.sender === account.id,
        })),
    };
  }

  async send(account: Account, id: string, input: Record<string, unknown>) {
    const room = await this.access(account, id);
    const body = str(input.body, 2000);
    return this.db.transaction(async (manager) => {
      const message = await manager
        .getRepository(TutorMessage)
        .save({ chat: room.id, sender: account.id, body, sent: new Date() });
      await manager
        .getRepository(TutorChat)
        .update(room.id, { updated: message.sent });
      return {
        id: message.id,
        sent: message.sent,
        body: message.body,
        mine: true,
      };
    });
  }

  async meeting(account: Account, id: string, input: Record<string, unknown>) {
    const room = await this.access(account, id);
    if (room.tutor !== account.id || !account.approved)
      throw new ForbiddenException(
        "Only the tutor can update the meeting link.",
      );
    const raw = str(input.url, 500, false);
    let meetUrl: string | null = null;
    if (raw) {
      try {
        const parsed = new URL(raw);
        const path = parsed.pathname.replace(/\/$/, "").toLowerCase();
        if (
          parsed.origin !== "https://meet.google.com" ||
          parsed.username ||
          parsed.password ||
          !/^\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/.test(path)
        )
          throw Error();
        meetUrl = parsed.origin + path;
      } catch {
        throw new BadRequestException(
          "Paste a Google Meet link such as https://meet.google.com/abc-defg-hij.",
        );
      }
    }
    await this.db.getRepository(TutorChat).update(id, { meetUrl });
    return { meetUrl };
  }
}

import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
} from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import { DataSource, MoreThan } from "typeorm";
import { Account } from "../accounts/accounts.model";
import { ConsultationSlot } from "./tutoring.model";
import { str } from "../../shared/fields";

@Injectable()
export class Consultations {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  async list(account: Account) {
    const slots = await this.db.getRepository(ConsultationSlot).find({
      where: { ends: MoreThan(new Date()) },
      order: { starts: "ASC" },
    });
    const tutors = await this.db
      .getRepository(Account)
      .findBy({ role: "teacher", approved: true });
    const names = new Map(tutors.map((tutor) => [tutor.id, tutor.name]));
    return slots.flatMap((slot) => {
      const tutor = names.get(slot.tutor);
      if (!tutor) return [];
      const mine = slot.tutor === account.id || slot.student === account.id;
      if (!mine && (slot.student || slot.starts.getTime() <= Date.now()))
        return [];
      return [
        {
          id: slot.id,
          tutor,
          topic: slot.topic,
          price: slot.price,
          starts: slot.starts,
          ends: slot.ends,
          mine,
          booked: Boolean(slot.student),
          host: slot.tutor === account.id,
        },
      ];
    });
  }

  async publish(account: Account, input: Record<string, unknown>) {
    const topic = str(input.topic, 120);
    const starts = new Date(str(input.starts, 32));
    const minutes = Number(input.minutes);
    const price = input.price === undefined ? 0 : input.price;
    if (typeof price !== "number" || !Number.isSafeInteger(price) || price < 0 || price > 10000000)
      throw new BadRequestException("Choose a consultation price of ৳0 to ৳100,000.");
    if (
      !Number.isFinite(starts.getTime()) ||
      starts.getTime() < Date.now() ||
      starts.getTime() > Date.now() + 90 * 86400000 ||
      ![15, 30, 45, 60].includes(minutes)
    )
      throw new BadRequestException(
        "Choose a future slot within the next 90 days.",
      );
    const ends = new Date(starts.getTime() + minutes * 60000);
    return this.db.transaction(async (manager) => {
      await manager.getRepository(Account).findOneOrFail({
        where: { id: account.id },
        lock: { mode: "pessimistic_write" },
      });
      const repo = manager.getRepository(ConsultationSlot);
      const overlap = await repo
        .createQueryBuilder("slot")
        .where(
          "slot.tutor = :tutor AND slot.starts < :ends AND slot.ends > :starts",
          { tutor: account.id, starts, ends },
        )
        .getExists();
      if (overlap)
        throw new ConflictException("This overlaps another consultation.");
      const saved = await repo.save({
        tutor: account.id,
        topic,
        price,
        starts,
        ends,
        student: null,
      });
      return { id: saved.id };
    });
  }

  async book(account: Account, id: string) {
    if (account.role !== "student") throw new ForbiddenException();
    const result = await this.db
      .getRepository(ConsultationSlot)
      .createQueryBuilder()
      .update()
      .set({ student: account.id })
      .where("id = :id AND student IS NULL AND price = 0 AND starts > CURRENT_TIMESTAMP(3)", {
        id,
      })
      .execute();
    if (!result.affected)
      throw new ConflictException("This slot is no longer available.");
    return { ok: true };
  }
}

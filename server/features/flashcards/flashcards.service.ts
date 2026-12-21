import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import { DataSource, EntityManager, IsNull, LessThan, Not } from "typeorm";
import { str } from "../../shared/fields";
import { studyRequest } from "../study/study-client";
import { FlashcardSource } from "./flashcard-source";
import { Flashcard, FlashcardCollection } from "./flashcard.model";

const draftLifetime = 24 * 60 * 60 * 1000;
type CardText = Pick<Flashcard, "front" | "back">;

function cardText(value: unknown, limit: number) {
  return typeof value === "string" && value.trim().length <= limit
    ? value.trim()
    : "";
}

function normalize(value: string) {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s\p{P}]+/gu, " ")
    .trim();
}

function validateCards(value: unknown, count: number): CardText[] {
  const invalid = () =>
    new ServiceUnavailableException(
      "Gemini did not return enough distinct flashcards. Try regenerating or choose fewer cards.",
    );
  if (!Array.isArray(value) || value.length !== count) throw invalid();
  const fronts = new Set<string>();
  const backs = new Set<string>();
  return value.map((item: unknown) => {
    if (
      !item ||
      typeof item !== "object" ||
      !("front" in item) ||
      !("back" in item)
    )
      throw invalid();
    const front = cardText(item.front, 180),
      back = cardText(item.back, 320);
    const key = normalize(front),
      answer = normalize(back);
    if (
      !key ||
      !answer ||
      fronts.has(key) ||
      backs.has(answer) ||
      key === answer
    )
      throw invalid();
    fronts.add(key);
    backs.add(answer);
    return { front, back };
  });
}

@Injectable()
export class FlashcardsService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly source: FlashcardSource,
  ) {}

  private info(collection: FlashcardCollection) {
    const {
      id,
      title,
      lessonId,
      lessonTitle,
      course,
      segment,
      segmentTitle,
      updatedAt,
    } = collection;
    return {
      id,
      title,
      lessonId,
      lessonTitle,
      course,
      segment,
      segmentTitle,
      updatedAt,
    };
  }

  private card(card: Flashcard) {
    const { id, front, back, status } = card;
    return { id, front, back, status };
  }

  private async detail(
    manager: EntityManager,
    collection: FlashcardCollection,
  ) {
    const cards = await manager.find(Flashcard, {
      where: { collectionId: collection.id },
      order: { position: "ASC" },
    });
    return {
      ...this.info(collection),
      cards: cards.map((card) => this.card(card)),
    };
  }

  private async owned(
    manager: EntityManager,
    ownerId: string,
    id: string,
    lock = false,
  ) {
    const result = await manager.getRepository(FlashcardCollection).findOne({
      where: { id, ownerId, savedAt: Not(IsNull()) },
      ...(lock ? { lock: { mode: "pessimistic_write" as const } } : {}),
    });
    if (!result) throw new NotFoundException("Flashcard collection not found.");
    return result;
  }

  async list(ownerId: string) {
    const { entities, raw } = await this.db
      .getRepository(FlashcardCollection)
      .createQueryBuilder("deck")
      .addSelect(
        (sub) =>
          sub
            .select("COUNT(*)")
            .from(Flashcard, "card")
            .where("card.collectionId = deck.id"),
        "total",
      )
      .addSelect(
        (sub) =>
          sub
            .select("COUNT(*)")
            .from(Flashcard, "card")
            .where("card.collectionId = deck.id AND card.status = 'known'"),
        "known",
      )
      .addSelect(
        (sub) =>
          sub
            .select("COUNT(*)")
            .from(Flashcard, "card")
            .where("card.collectionId = deck.id AND card.status = 'review'"),
        "review",
      )
      .where("deck.ownerId = :ownerId AND deck.savedAt IS NOT NULL", {
        ownerId,
      })
      .orderBy("deck.updatedAt", "DESC")
      .addOrderBy("deck.id", "ASC")
      .getRawAndEntities();
    return entities.map((deck, index) => ({
      ...this.info(deck),
      total: Number(raw[index].total),
      known: Number(raw[index].known),
      review: Number(raw[index].review),
    }));
  }

  async get(ownerId: string, id: string) {
    const collection = await this.owned(this.db.manager, ownerId, id);
    return this.detail(this.db.manager, collection);
  }

  async generate(ownerId: string, input: Record<string, unknown>) {
    const title = str(input.title, 120);
    const lessonId = str(input.lessonId, 40);
    const count = input.count;
    if (count !== 5 && count !== 10 && count !== 15 && count !== 20)
      throw new BadRequestException("Choose 5, 10, 15, or 20 flashcards.");
    const segment = input.segment ?? null;
    if (
      segment !== null &&
      (typeof segment !== "number" ||
        !Number.isSafeInteger(segment) ||
        segment < 0)
    )
      throw new BadRequestException("Choose a valid video segment.");
    const { transcript, ...source } = await this.source.resolve(
      lessonId,
      segment,
    );
    const cards = validateCards(
      await studyRequest("flashcards", {
        transcript,
        count,
        title: source.segmentTitle ?? source.lessonTitle,
      }),
      count,
    );
    return this.db.transaction("READ COMMITTED", async (manager) => {
      await manager.delete(FlashcardCollection, {
        savedAt: IsNull(),
        createdAt: LessThan(new Date(Date.now() - draftLifetime)),
      });
      const draft = await manager.save(FlashcardCollection, {
        ...source,
        title,
        ownerId,
        savedAt: null,
      });
      await manager.insert(
        Flashcard,
        cards.map((card, position) => ({
          ...card,
          collectionId: draft.id,
          position,
        })),
      );
      return this.detail(manager, draft);
    });
  }

  async save(ownerId: string, id: string) {
    return this.db.transaction(async (manager) => {
      const collection = await manager.findOne(FlashcardCollection, {
        where: { id, ownerId },
        lock: { mode: "pessimistic_write" },
      });
      if (
        !collection ||
        (!collection.savedAt &&
          Date.now() - collection.createdAt.getTime() >= draftLifetime)
      )
        throw new NotFoundException(
          "Flashcard preview expired or was not found. Generate the cards again.",
        );
      if (!collection.savedAt) {
        collection.savedAt = new Date();
        await manager.save(collection);
      }
      return this.detail(manager, collection);
    });
  }

  async rename(ownerId: string, id: string, input: Record<string, unknown>) {
    const title = str(input.title, 120);
    return this.db.transaction(async (manager) => {
      const collection = await this.owned(manager, ownerId, id, true);
      collection.title = title;
      await manager.save(collection);
      return this.info(collection);
    });
  }

  async remove(ownerId: string, id: string) {
    const result = await this.db.manager.delete(FlashcardCollection, {
      id,
      ownerId,
      savedAt: Not(IsNull()),
    });
    if (!result.affected)
      throw new NotFoundException("Flashcard collection not found.");
    return { ok: true };
  }

  async revise(
    ownerId: string,
    id: string,
    cardId: string,
    input: Record<string, unknown>,
  ) {
    const status = input.status;
    if (status !== "known" && status !== "review")
      throw new BadRequestException("Choose a revision status.");
    return this.db.transaction(async (manager) => {
      await this.owned(manager, ownerId, id, true);
      const result = await manager.update(
        Flashcard,
        { id: cardId, collectionId: id },
        { status },
      );
      if (!result.affected)
        throw new NotFoundException("Flashcard not found in this collection.");
      await manager.update(FlashcardCollection, id, { updatedAt: new Date() });
      return { id: cardId, status };
    });
  }
}

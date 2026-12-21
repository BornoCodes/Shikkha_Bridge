import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { EntityManager, In } from "typeorm";
import { str } from "../../shared/fields";
import { Account } from "../accounts/accounts.model";
import { Course } from "../lessons/lessons.model";
import {
  CourseEnrollment,
  ExamQuestion,
  Input,
  LearningAttempt,
} from "./learning.model";
import { CourseInfo, integer, LearningStore } from "./learning.store";
import { answerKey } from "./question-bank";
import {
  masteryTarget,
  NotebookAnnotation,
  NotebookClassSettings,
  NotebookEntry,
  NotebookEvent,
  NotebookImport,
} from "./notebook.model";

const identity = (question: Pick<ExamQuestion, "key" | "topic">) =>
  JSON.stringify([question.topic, question.key]);
const safeTitle = (value: string) => value.slice(0, 180);

@Injectable()
export class NotebookService {
  constructor(private readonly store: LearningStore) {}

  private async snapshots(manager: EntityManager, id: string) {
    try {
      return await this.store.course(id, manager);
    } catch (error) {
      if (!(error instanceof NotFoundException)) throw error;
      // Removed lessons keep their saved content but must never be returned as playable.
      const removed = await manager.findOneBy(Course, { id, removed: true });
      return removed?.data as CourseInfo | undefined;
    }
  }

  async importHistory(manager: EntityManager, student: string) {
    if (await manager.existsBy(NotebookImport, { student })) return;
    const attempts = await manager
      .getRepository(LearningAttempt)
      .createQueryBuilder("a")
      .addSelect("a.paper")
      .where("a.student = :student AND a.resultAt IS NOT NULL", { student })
      .orderBy("a.resultAt", "ASC")
      .addOrderBy("a.id", "ASC")
      .getMany();
    const courses = new Map<string, CourseInfo | undefined>();
    for (const attempt of attempts) {
      if (!courses.has(attempt.course))
        courses.set(
          attempt.course,
          await this.snapshots(manager, attempt.course),
        );
      await this.record(manager, attempt, courses.get(attempt.course), true);
    }
    await manager.insert(NotebookImport, { student });
  }

  async record(
    manager: EntityManager,
    attempt: LearningAttempt,
    course?: CourseInfo,
    historical = false,
  ) {
    const at = attempt.resultAt;
    if (!at || !attempt.result) return;
    for (const [index, question] of attempt.paper.entries()) {
      const outcome = attempt.result.outcomes[index];
      const revising = attempt.kind === "revision";
      if (outcome !== "wrong" && !(revising && outcome === "correct")) continue;
      let entry = await manager.findOneBy(NotebookEntry, {
        student: attempt.student,
        course: attempt.course,
        topic: question.topic,
        questionKey: question.key,
      });
      const answer = attempt.answers[index] ?? "";
      if (revising) {
        if (!entry || entry.hidden) continue;
        await this.revision(
          manager,
          entry,
          answer,
          "attempt:" + attempt.id + ":" + index,
          at,
          !historical,
        );
        continue;
      }
      const segment = course?.segments?.[question.topic];
      if (!entry) {
        entry = manager.create(NotebookEntry, {
          student: attempt.student,
          course: attempt.course,
          questionKey: question.key,
          topic: question.topic,
          subject: (course?.subject ?? "Uncategorized").slice(0, 120),
          courseTitle: safeTitle(course?.title ?? "Unavailable lesson"),
          topicTitle: safeTitle(
            segment?.title ?? "Segment " + (question.topic + 1),
          ),
          firstWrong: at,
          wrongCount: 0,
          status: "new",
          note: "",
          bookmarked: false,
        });
      }
      const latest =
        !entry.lastWrong || at.getTime() >= entry.lastWrong.getTime();
      if (latest) {
        Object.assign(entry, {
          attempt: attempt.id,
          index,
          question,
          answer,
          lastWrong: at,
          hidden: false,
          end: segment?.end ?? entry.end ?? null,
          streak: 0,
          status: entry.status === "new" ? "new" : "reviewing",
        });
      }
      if (at < entry.firstWrong) entry.firstWrong = at;
      entry.wrongCount++;
      await manager.save(entry);
      await this.event(
        manager,
        entry,
        "attempt:" + attempt.id + ":" + index,
        "wrong",
        attempt.kind,
        answer,
        at,
      );
    }
  }

  private event(
    manager: EntityManager,
    entry: NotebookEntry,
    request: string,
    outcome: NotebookEvent["outcome"],
    kind: NotebookEvent["kind"],
    answer: string,
    at: Date,
  ) {
    return manager.insert(NotebookEvent, {
      entry: entry.id,
      student: entry.student,
      request,
      outcome,
      kind,
      answer,
      at,
    });
  }

  private async revision(
    manager: EntityManager,
    entry: NotebookEntry,
    answer: string,
    request: string,
    at: Date,
    reward = true,
  ) {
    const previous = await manager.findOneBy(NotebookEvent, {
      entry: entry.id,
      request,
    });
    if (previous) return previous.outcome === "correct";
    const correct = entry.question.accepted.some(
      (value) => answerKey(value) === answerKey(answer),
    );
    const wasMastered = entry.status === "mastered";
    entry.streak = correct ? Math.min(masteryTarget, entry.streak + 1) : 0;
    entry.status = entry.streak >= masteryTarget ? "mastered" : "reviewing";
    if (!correct) {
      entry.wrongCount++;
      entry.lastWrong = at;
      entry.answer = answer;
    }
    await manager.save(entry);
    await this.event(
      manager,
      entry,
      request,
      correct ? "correct" : "wrong",
      "revision",
      answer,
      at,
    );
    if (reward && !wasMastered && entry.status === "mastered") {
      await this.store.award(
        manager,
        entry.student,
        "mistake:" + entry.course + ":" + entry.questionKey,
        "mistake",
        "Mastered a missed question",
      );
    }
    return correct;
  }

  private async personal(manager: EntityManager, student: string, id: string) {
    const entry = await manager.findOneBy(NotebookEntry, {
      student,
      id,
      hidden: false,
    });
    if (!entry) throw new NotFoundException("Notebook entry not found.");
    return entry;
  }

  private async present(
    manager: EntityManager,
    entries: NotebookEntry[],
    includePersonal: boolean,
  ) {
    const grouped = new Map<
      string,
      { course?: CourseInfo; annotations: Map<string, NotebookAnnotation> }
    >();
    for (const id of new Set(entries.map((item) => item.course))) {
      let course: CourseInfo | undefined;
      try {
        course = await this.store.course(id, manager);
      } catch (error) {
        if (!(error instanceof NotFoundException)) throw error;
      }
      const annotations = await manager.findBy(NotebookAnnotation, {
        course: id,
      });
      grouped.set(id, {
        course,
        annotations: new Map(
          annotations.map((item) => [
            identity({ topic: item.topic, key: item.questionKey }),
            item,
          ]),
        ),
      });
    }
    return entries.map((item) => {
      const row = grouped.get(item.course)!;
      const segment = row.course?.segments[item.topic];
      const override = row.annotations.get(identity(item.question));
      const start = override?.start ?? item.question.timestamp;
      const end = override ? override.end : item.end;
      const videoAvailable = Boolean(
        (segment?.youtubeId || segment?.video) &&
        start >= (segment?.start ?? 0) &&
        start < (segment?.end ?? Infinity) &&
        (end === null || end <= (segment?.end ?? Infinity)),
      );
      return {
        id: item.id,
        course: item.course,
        topic: item.topic,
        subject: item.subject,
        courseTitle: item.courseTitle,
        topicTitle: item.topicTitle,
        attempt: item.attempt,
        index: item.index,
        answer: item.answer,
        firstWrong: item.firstWrong,
        lastWrong: item.lastWrong,
        wrongCount: item.wrongCount,
        streak: item.streak,
        status: item.status,
        question: {
          ...item.question,
          explanation: override?.explanation ?? item.question.explanation,
          timestamp: start,
        },
        end,
        videoAvailable,
        ...(includePersonal
          ? { note: item.note, bookmarked: item.bookmarked }
          : {}),
      };
    });
  }

  private withStudent<T>(
    student: string,
    action: (manager: EntityManager) => Promise<T>,
  ) {
    return this.store.db.transaction("READ COMMITTED", async (manager) => {
      await this.store.lock(manager, student);
      await this.importHistory(manager, student);
      return action(manager);
    });
  }

  async list(student: string) {
    return this.withStudent(student, async (manager) => {
      const entries = await manager.findBy(NotebookEntry, {
        student,
        hidden: false,
      });
      const history = await manager
        .getRepository(NotebookEvent)
        .createQueryBuilder("event")
        .select([
          "event.entry AS entry",
          "event.at AS at",
          "event.outcome AS outcome",
          "event.kind AS kind",
        ])
        .innerJoin(
          NotebookEntry,
          "entry",
          "entry.id = event.entry AND entry.hidden = false",
        )
        .where("event.student = :student", { student })
        .orderBy("event.at", "ASC")
        .getRawMany();
      return {
        entries: await this.present(manager, entries, true),
        history,
        masteryTarget,
      };
    });
  }

  async revise(student: string, id: string, input: Input) {
    const answer = str(input.answer, 320).trim();
    const request = str(input.request, 60);
    if (!/^[a-zA-Z0-9-]{16,60}$/.test(request))
      throw new BadRequestException("Enter a valid revision request.");
    return this.withStudent(student, async (manager) => {
      const entry = await this.personal(manager, student, id);
      if (
        entry.question.type !== "short" &&
        !entry.question.options.includes(answer)
      )
        throw new BadRequestException("Choose an available answer.");
      const correct = await this.revision(
        manager,
        entry,
        answer,
        "practice:" + request,
        new Date(),
      );
      return {
        correct,
        entry: (await this.present(manager, [entry], true))[0],
      };
    });
  }

  async update(student: string, id: string, input: Input) {
    return this.withStudent(student, async (manager) => {
      const entry = await this.personal(manager, student, id);
      if (input.note !== undefined) entry.note = str(input.note, 2000, false);
      if (input.bookmarked !== undefined) {
        if (typeof input.bookmarked !== "boolean")
          throw new BadRequestException("Choose a bookmark state.");
        entry.bookmarked = input.bookmarked;
      }
      if (input.review === true && entry.status === "new")
        entry.status = "reviewing";
      await manager.save(entry);
      return (await this.present(manager, [entry], true))[0];
    });
  }

  async remove(student: string, id: string) {
    return this.withStudent(student, async (manager) => {
      const entry = await this.personal(manager, student, id);
      await manager.update(NotebookEntry, entry.id, {
        hidden: true,
        note: "",
        bookmarked: false,
        streak: 0,
        status: "new",
      });
      return { ok: true };
    });
  }

  async classNotebook(teacher: string, id: string) {
    const course = await this.store.owned(id, teacher);
    const manager = this.store.db.manager;
    const setting = await manager.findOneBy(NotebookClassSettings, {
      course: id,
    });
    const enrollments = await manager.findBy(CourseEnrollment, { course: id });
    const enrolled = new Set(enrollments.map((row) => row.student));
    const students =
      setting?.named && enrolled.size
        ? (await manager.findBy(Account, { id: In([...enrolled]) })).map(
            ({ id, name }) => ({ id, name }),
          )
        : [];
    const names = new Map(students.map((row) => [row.id, row.name]));
    const attempts = await manager
      .getRepository(LearningAttempt)
      .createQueryBuilder("a")
      .addSelect("a.paper")
      .where(
        "a.course = :id AND a.resultAt IS NOT NULL AND a.kind <> 'revision'",
        { id },
      )
      .orderBy("a.resultAt", "ASC")
      .getMany();
    const topics = new Map<
      number,
      { topic: number; title: string; wrong: number; responses: number }
    >();
    const questions = new Map<
      string,
      {
        question: ExamQuestion;
        wrong: number;
        responses: number;
        students: Set<string>;
      }
    >();
    for (const attempt of attempts) {
      if (!enrolled.has(attempt.student)) continue;
      attempt.paper.forEach((question, index) => {
        const outcome = attempt.result?.outcomes[index];
        if (outcome !== "correct" && outcome !== "wrong") return;
        const key = identity(question);
        const row = questions.get(key) ?? {
          question,
          wrong: 0,
          responses: 0,
          students: new Set<string>(),
        };
        const topic = topics.get(question.topic) ?? {
          topic: question.topic,
          title:
            course.segments[question.topic]?.title ??
            "Segment " + (question.topic + 1),
          wrong: 0,
          responses: 0,
        };
        row.responses++;
        topic.responses++;
        if (outcome === "wrong") {
          row.wrong++;
          topic.wrong++;
          row.students.add(attempt.student);
        }
        questions.set(key, row);
        topics.set(question.topic, topic);
      });
    }
    const annotations = new Map(
      (await manager.findBy(NotebookAnnotation, { course: id })).map((row) => [
        identity({ topic: row.topic, key: row.questionKey }),
        row,
      ]),
    );
    const ranked = [...questions.values()]
      .filter((row) => row.wrong)
      .sort((a, b) => b.wrong - a.wrong);
    return {
      named: setting?.named ?? false,
      students,
      questions: ranked.map((row) => {
        const annotation = annotations.get(identity(row.question));
        return {
          question: row.question,
          wrong: row.wrong,
          responses: row.responses,
          affected: row.students.size,
          names: students.length
            ? [...row.students].flatMap((student) => names.get(student) ?? [])
            : [],
          explanation: annotation?.explanation ?? row.question.explanation,
          start: annotation?.start ?? row.question.timestamp,
          end: annotation
            ? annotation.end
            : (course.segments[row.question.topic]?.end ?? null),
        };
      }),
      topics: [...topics.values()].sort(
        (a, b) => b.wrong / b.responses - a.wrong / a.responses,
      ),
    };
  }

  async classSettings(teacher: string, course: string, input: Input) {
    await this.store.owned(course, teacher);
    if (typeof input.named !== "boolean")
      throw new BadRequestException("Choose a class privacy setting.");
    await this.store.db.manager.save(NotebookClassSettings, {
      course,
      named: input.named,
    });
    return { named: input.named };
  }

  async classStudent(teacher: string, course: string, student: string) {
    await this.store.owned(course, teacher);
    await this.store.enrolled(course, student);
    if (
      !(
        await this.store.db.manager.findOneBy(NotebookClassSettings, { course })
      )?.named
    )
      throw new NotFoundException(
        "Individual notebooks are unavailable in anonymous view.",
      );
    return this.withStudent(student, async (manager) =>
      this.present(
        manager,
        await manager.findBy(NotebookEntry, { student, course, hidden: false }),
        false,
      ),
    );
  }

  async annotate(teacher: string, courseId: string, input: Input) {
    const course = await this.store.owned(courseId, teacher);
    const topic = integer(
      input.topic,
      0,
      course.segments.length - 1,
      "Segment",
    );
    const questionKey = str(input.key, 150);
    const report = await this.classNotebook(teacher, courseId);
    if (
      !report.questions.some(
        ({ question }) =>
          question.topic === topic && question.key === questionKey,
      )
    )
      throw new NotFoundException("Question not found in this course.");
    const segment = course.segments[topic];
    const start = integer(
      input.start,
      segment.start ?? 0,
      (segment.end ?? 86400) - 1,
      "Clip start",
    );
    const end =
      input.end == null
        ? (segment.end ?? null)
        : integer(input.end, start + 1, segment.end ?? 86400, "Clip end");
    await this.store.db.manager.save(NotebookAnnotation, {
      course: courseId,
      topic,
      questionKey,
      start,
      end,
      explanation: str(input.explanation, 3000),
    });
    return { ok: true };
  }
}

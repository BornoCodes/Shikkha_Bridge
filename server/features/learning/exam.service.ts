import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";
import { randomInt } from "node:crypto";
import { EntityManager, IsNull, LessThanOrEqual } from "typeorm";
import { str } from "../../shared/fields";
import {
  dateTime,
  integer,
  choice,
  clean,
  CourseInfo,
  LearningStore,
  minute,
} from "./learning.store";
import { answerKey, QuestionBank } from "./question-bank";
import { evidence, overall, priority, readiness } from "./readiness";
import {
  CourseEnrollment,
  ExamSettings,
  ExamQuestion,
  LearningAttempt,
  OfficialExam,
  Input,
  difficulties,
  questionTypes,
  examModes,
} from "./learning.model";

function validate(
  input: Input,
  course: CourseInfo,
  weights: Record<string, number>,
): ExamSettings {
  const topics =
    Array.isArray(input.topics) && input.topics.length
      ? [
          ...new Set(
            input.topics.map((value) =>
              integer(value, 0, course.segments.length - 1, "Topic"),
            ),
          ),
        ]
      : course.segments
          .map((_, index) => index)
          .filter(
            (index) =>
              !Object.keys(weights).length || weights[String(index)] > 0,
          );
  if (!topics.length || topics.length > 12)
    throw new BadRequestException("Select up to 12 syllabus topics.");
  const rawTypes = input.types;
  if (!Array.isArray(rawTypes) || !rawTypes.length || rawTypes.length > 3)
    throw new BadRequestException("Select at least one question type.");
  const date = input.date ? str(input.date, 10) : null;
  if (date) dateTime(date + "T00:00Z");
  return {
    course: course.id,
    topics,
    difficulty: choice(
      input.difficulty,
      [...difficulties, "mixed"],
      "difficulty",
    ),
    types: [
      ...new Set(
        rawTypes.map((value) => choice(value, questionTypes, "question type")),
      ),
    ],
    date,
    duration: integer(input.duration, 5, 180, "Exam minutes"),
    marks: integer(input.marks, 1, 200, "Marks"),
    preparation: integer(input.preparation, 0, 30000, "Preparation minutes"),
    mode: choice(input.mode, examModes, "exam mode"),
    repeat: input.repeat === true,
    untimed: input.untimed === true,
  };
}
function tag(question: ExamQuestion) {
  return question.key.replace(/-(short|tf)$/, "");
}

@Injectable()
export class ExamService implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private running = false;
  private log = new Logger(ExamService.name);

  constructor(
    private readonly store: LearningStore,
    private readonly bank: QuestionBank,
  ) {}
  onModuleInit() {
    this.timer = setInterval(() => void this.sweep(), 15000);
    this.timer.unref();
  }
  onModuleDestroy() {
    clearInterval(this.timer);
  }

  private async setup(input: Input) {
    const course = await this.store.course(str(input.course, 40));
    const policy = await this.store.policy(course.id);
    const settings = validate(input, course, policy.weights);
    return { course, settings, weights: policy.weights };
  }

  async assess(student: string, input: Input) {
    const { course, settings, weights } = await this.setup(input);
    const attempts = await evidence(this.store.db.manager, student, course.id);
    const topics = readiness(course, settings, weights, attempts);
    return { topics, overall: overall(topics), officialWeights: weights };
  }

  async syllabus(student: string, id: string, pasted: unknown) {
    const course = await this.store.course(id);
    const policy = await this.store.policy(id);
    const text = clean(str(pasted, 12000, false));
    const topics = course.segments.map((item, index) => ({
      index,
      title: item.title,
      weight: policy.weights[String(index)] ?? 1,
      matched: Boolean(
        text &&
          clean(item.title)
            .split(" ")
            .filter((word) => word.length > 3)
            .some((word) => text.split(" ").includes(word)),
      ),
    }));
    const official = await this.store.db.manager.find(OfficialExam, {
      where: { course: id },
      order: { createdAt: "DESC" },
      take: 30,
    });
    const joined = await this.store.db.manager.existsBy(CourseEnrollment, {
      course: id,
      student,
    });
    return {
      topics,
      official: official.map(({ id, title, settings }) => ({
        id,
        title,
        duration: settings.duration,
        marks: settings.marks,
        date: settings.date,
      })),
      joined,
    };
  }

  private pick(
    settings: ExamSettings,
    ratings: ReturnType<typeof readiness>,
    bank: ExamQuestion[],
    attempts: LearningAttempt[],
  ) {
    const weak = new Set(
      ratings
        .filter((topic) => topic.score !== null && topic.score < 60)
        .map((topic) => topic.index),
    );
    const topics =
      settings.mode === "weak"
        ? settings.topics.filter((index) => weak.has(index))
        : settings.topics;
    if (!topics.length)
      throw new BadRequestException(
        "Take more quizzes to identify weak topics, or select Full Exam.",
      );
    const count =
      settings.mode === "quick"
        ? 10
        : Math.min(
            32,
            settings.marks,
            Math.max(
              topics.length,
              settings.types.length,
              Math.ceil(settings.duration / 4),
            ),
          );
    if (
      count < topics.length ||
      settings.marks < count ||
      count < settings.types.length
    )
      throw new BadRequestException(
        "Increase marks or choose fewer syllabus topics or question types.",
      );
    if (settings.mode === "quick" && settings.duration < 10)
      throw new BadRequestException(
        "Allow at least 10 minutes for a 10-question test.",
      );
    const latest = attempts.find((attempt) => attempt.kind === "exam");
    const excluded = new Set(
      settings.repeat ? [] : (latest?.paper.map((item) => tag(item)) ?? []),
    );
    const incorrect = new Set(
      attempts.flatMap((attempt) =>
        attempt.paper.flatMap((item, index) =>
          attempt.result?.outcomes[index] === "wrong" ? [tag(item)] : [],
        ),
      ),
    );
    const candidates = bank
      .filter(
        (item) =>
          topics.includes(item.topic) &&
          settings.types.includes(item.type) &&
          (settings.difficulty === "mixed" ||
            item.difficulty === settings.difficulty) &&
          !excluded.has(tag(item)),
      )
      .map((item) => ({ item, shuffle: randomInt(0, 1000) }))
      .sort(
        (a, b) =>
          Number(b.item.source === "teacher") -
            Number(a.item.source === "teacher") || b.shuffle - a.shuffle,
      )
      .map((entry) => entry.item);
    const selected: ExamQuestion[] = [];
    const used = new Set<string>();
    const usedText = new Set<string>();
    const select = (pool: ExamQuestion[], preferWrong: boolean) => {
      const possible = pool.filter(
        (item) => !used.has(tag(item)) && !usedText.has(clean(item.prompt)),
      );
      const item =
        possible.find((row) => incorrect.has(tag(row)) === preferWrong) ??
        possible[0];
      if (item) {
        selected.push(item);
        used.add(tag(item));
        usedText.add(clean(item.prompt));
      }
      return Boolean(item);
    };
    for (const topic of topics) {
      const needed = settings.types.filter(
        (type) => !selected.some((item) => item.type === type),
      );
      const pool = candidates.filter((item) => item.topic === topic);
      if (
        !select(
          pool.filter((item) => needed.includes(item.type)),
          selected.length % 3 === 0,
        ) &&
        !select(pool, false)
      )
        throw new ConflictException(
          "A selected topic lacks eligible questions. Try Mixed difficulty, enable repeat practice, or ask your teacher to add questions.",
        );
    }
    for (const type of settings.types)
      if (!selected.some((item) => item.type === type)) {
        if (
          selected.length >= count ||
          !select(
            candidates.filter((item) => item.type === type),
            false,
          )
        )
          throw new ConflictException(
            "The question bank lacks a selected question type. Change the question types or ask your teacher.",
          );
      }
    const ranked = ratings.filter((item) => topics.includes(item.index));
    while (selected.length < count) {
      const ordered = ranked
        .slice()
        .sort(
          (a, b) =>
            priority(b) /
              (1 + selected.filter((item) => item.topic === b.index).length) -
            priority(a) /
              (1 + selected.filter((item) => item.topic === a.index).length),
        );
      if (
        !ordered.some((topic) =>
          select(
            candidates.filter((item) => item.topic === topic.index),
            selected.length % 3 === 0,
          ),
        )
      )
        break;
    }
    if (settings.mode === "quick" && selected.length !== 10)
      throw new ConflictException(
        "There are fewer than 10 matching questions. Select more topics, Mixed difficulty, or enable repeat practice.",
      );
    const total = selected.reduce((sum, item) => sum + item.marks, 0);
    const allocated = selected.map(
      (item) =>
        1 +
        Math.floor(((settings.marks - selected.length) * item.marks) / total),
    );
    for (
      let i = 0,
        remaining = settings.marks - allocated.reduce((a, b) => a + b, 0);
      i < remaining;
      i++
    )
      allocated[i % allocated.length]++;
    return selected
      .map((item, index) => ({ ...item, marks: allocated[index] }))
      .sort(
        (a, b) =>
          settings.types.indexOf(a.type) - settings.types.indexOf(b.type),
      );
  }

  private privateAttempt(manager: EntityManager, id: string, student: string) {
    return manager
      .getRepository(LearningAttempt)
      .createQueryBuilder("a")
      .addSelect("a.paper")
      .where("a.id=:id AND a.student=:student", { id, student })
      .getOne();
  }

  private view(attempt: LearningAttempt) {
    const {
      id,
      course,
      kind,
      topic,
      official,
      settings,
      answers,
      flags,
      deadline,
      pausedAt,
      resultAt,
      result,
      before,
    } = attempt;
    const paper = attempt.paper.map((item, index) => {
      const { key, accepted, explanation, timestamp, ...publicQuestion } = item;
      return result
        ? {
            ...publicQuestion,
            index,
            key,
            accepted,
            explanation,
            timestamp,
            outcome: result.outcomes[index],
          }
        : { ...publicQuestion, index };
    });
    return {
      id,
      course,
      kind,
      topic,
      official,
      settings,
      answers,
      flags,
      deadline,
      pausedAt,
      resultAt,
      result,
      before,
      paper,
      serverTime: new Date(),
      prediction: null as number[] | null,
    };
  }
  private async finishedView(
    attempt: LearningAttempt,
    manager = this.store.db.manager,
  ) {
    const view = this.view(attempt);
    if (attempt.result && attempt.kind === "exam") {
      const recent = (await evidence(manager, attempt.student, attempt.course))
        .filter((item) => item.kind === "exam")
        .slice(0, 5);
      if (recent.length) {
        const avg =
          recent.reduce(
            (sum, row) => sum + (100 * row.result!.score) / row.result!.marks,
            0,
          ) / recent.length;
        const margin = recent.length < 3 ? 15 : 10;
        view.prediction = [
          Math.max(0, Math.round(avg - margin)),
          Math.min(100, Math.round(avg + margin)),
        ];
      }
    }
    return view;
  }

  private async create(
    manager: EntityManager,
    student: string,
    course: CourseInfo,
    settings: ExamSettings,
    paper: ExamQuestion[],
    before: ReturnType<typeof readiness>,
    kind: LearningAttempt["kind"],
    topic: number | null,
    official: string | null,
  ) {
    const item = manager.create(LearningAttempt, {
      student,
      course: course.id,
      settings,
      paper,
      before,
      kind,
      topic,
      official,
      answers: {},
      flags: [],
      deadline: settings.untimed
        ? null
        : new Date(Date.now() + settings.duration * minute),
    });
    return this.view(await manager.save(item));
  }

  async start(student: string, input: Input) {
    const { course, settings } = await this.setup(input);
    const bank = await this.bank.bank(course, settings.topics);
    return this.store.db.transaction("READ COMMITTED", async (manager) => {
      await this.store.lock(manager, student);
      const old = await evidence(manager, student, course.id);
      const policy = await this.store.policy(course.id, manager);
      const topics = readiness(course, settings, policy.weights, old);
      const paper = this.pick(settings, topics, bank, old);
      await this.store.enroll(course.id, student, manager);
      return this.create(
        manager,
        student,
        course,
        settings,
        paper,
        topics,
        "exam",
        null,
        null,
      );
    });
  }

  async publish(teacher: string, courseId: string, input: Input) {
    const course = await this.store.owned(courseId, teacher);
    const policy = await this.store.policy(course.id);
    const settings = validate(
      { ...input, mode: "full", untimed: false, repeat: true },
      course,
      policy.weights,
    );
    const bank = await this.bank.bank(course, settings.topics);
    const paper = this.pick(
      settings,
      readiness(course, settings, policy.weights, []),
      bank,
      [],
    );
    const record = await this.store.db.manager.save(OfficialExam, {
      course: course.id,
      title: str(input.title, 120),
      settings,
      paper,
    });
    return { id: record.id };
  }

  async joinOfficial(student: string, id: string) {
    const official = await this.store.db
      .getRepository(OfficialExam)
      .createQueryBuilder("paper")
      .addSelect("paper.paper")
      .where("paper.id=:id", { id })
      .getOne();
    if (!official) throw new NotFoundException("Official mock exam not found.");
    const course = await this.store.course(official.course);
    return this.store.db.transaction("READ COMMITTED", async (manager) => {
      await this.store.lock(manager, student);
      await this.store.enrolled(course.id, student, manager);
      const existing = await manager.findOneBy(LearningAttempt, {
        student,
        official: id,
      });
      if (existing) {
        const attempt = (await this.privateAttempt(
          manager,
          existing.id,
          student,
        ))!;
        await this.expire(manager, attempt);
        return this.finishedView(attempt, manager);
      }
      if (
        official.settings.date &&
        new Date().toISOString().slice(0, 10) < official.settings.date
      )
        throw new ForbiddenException("This official exam has not opened yet.");
      const policy = await this.store.policy(course.id, manager);
      const before = readiness(
        course,
        official.settings,
        policy.weights,
        await evidence(manager, student, course.id),
      );
      return this.create(
        manager,
        student,
        course,
        official.settings,
        official.paper,
        before,
        "exam",
        null,
        id,
      );
    });
  }

  async quiz(student: string, id: string, index: number) {
    const course = await this.store.course(id);
    integer(index, 0, course.segments.length - 1, "Topic");
    const paper = (await this.bank.check(course, index)).slice(0, 4);
    if (!paper.length)
      throw new BadRequestException(
        "This segment has too little material for a quiz.",
      );
    const settings: ExamSettings = {
      course: id,
      topics: [index],
      difficulty: "mixed",
      types: ["mcq"],
      date: null,
      duration: 2,
      marks: paper.length,
      preparation: 0,
      mode: "full",
      repeat: true,
      untimed: false,
    };
    return this.store.db.transaction("READ COMMITTED", async (manager) => {
      await this.store.lock(manager, student);
      const pending = await manager.findOneBy(LearningAttempt, {
        student,
        course: id,
        topic: index,
        kind: "quiz",
        resultAt: IsNull(),
      });
      if (pending && (pending.deadline?.getTime() ?? 0) > Date.now())
        return this.view(
          (await this.privateAttempt(manager, pending.id, student))!,
        );
      await this.store.enroll(id, student, manager);
      const policy = await this.store.policy(id, manager);
      return this.create(
        manager,
        student,
        course,
        settings,
        paper,
        readiness(
          course,
          settings,
          policy.weights,
          await evidence(manager, student, id),
        ),
        "quiz",
        index,
        null,
      );
    });
  }

  async history(student: string, course?: string) {
    const rows = await this.store.db.manager.find(LearningAttempt, {
      where: { student, kind: "exam", ...(course ? { course } : {}) },
      order: { createdAt: "DESC" },
      take: 100,
    });
    return rows.map(
      ({
        id,
        course,
        official,
        settings,
        result,
        resultAt,
        createdAt,
        before,
      }) => ({
        id,
        course,
        official,
        settings,
        score: result?.score,
        marks: result?.marks,
        resultAt,
        createdAt,
        before: overall(before),
        after: result ? overall(result.after) : null,
      }),
    );
  }

  async get(student: string, id: string) {
    return this.edit(student, id, {}, "read");
  }

  async edit(
    student: string,
    id: string,
    input: Input,
    action: "read" | "save" | "submit" | "pause" | "resume",
  ) {
    const view = await this.store.db.transaction(
      "READ COMMITTED",
      async (manager) => {
        await this.store.lock(manager, student);
        const item = await this.privateAttempt(manager, id, student);
        if (!item) throw new NotFoundException("Assessment not found.");
        await this.expire(manager, item);
        if (item.resultAt) {
          if (action === "save" || action === "pause" || action === "resume")
            return null;
          return this.finishedView(item, manager);
        }
        if (action === "pause" || action === "resume") {
          if (!item.settings.untimed)
            throw new ConflictException("Only untimed practice can be paused.");
          if (action === "pause" && !item.pausedAt) item.pausedAt = new Date();
          if (action === "resume" && item.pausedAt) {
            item.pausedSeconds += Math.round(
              (Date.now() - item.pausedAt.getTime()) / 1000,
            );
            item.pausedAt = null;
          }
          await manager.save(item);
        }
        if (action === "save" || action === "submit") {
          if (item.pausedAt)
            throw new ConflictException(
              "Resume practice before editing or submitting.",
            );
          this.apply(item, input);
          if (action === "submit") await this.grade(manager, item, new Date());
          else await manager.save(item);
        }
        return this.finishedView(item, manager);
      },
    );
    if (!view)
      throw new ConflictException(
        "This assessment has already been submitted.",
      );
    return view;
  }

  private apply(item: LearningAttempt, input: Input) {
    const entries = input.answers;
    if (entries !== undefined) {
      if (
        !entries ||
        typeof entries !== "object" ||
        Array.isArray(entries) ||
        Object.keys(entries).length > item.paper.length
      )
        throw new BadRequestException("Invalid response values.");
      for (const [key, value] of Object.entries(entries)) {
        if (!/^\d+$/.test(key))
          throw new BadRequestException("Unknown question.");
        const index = integer(
          Number(key),
          0,
          item.paper.length - 1,
          "Question",
        );
        const question = item.paper[index];
        if (typeof value !== "string")
          throw new BadRequestException("Provide a text answer.");
        const answer = str(value, 320, false);
        if (
          answer &&
          question.type !== "short" &&
          !question.options.includes(answer)
        )
          throw new BadRequestException("Choose one of the available answers.");
        if (answer) item.answers[index] = answer;
        else delete item.answers[index];
      }
    }
    if (input.flag !== undefined) {
      const index = integer(input.flag, 0, item.paper.length - 1, "Question");
      if (typeof input.flagged !== "boolean")
        throw new BadRequestException("Choose a review status.");
      item.flags = input.flagged
        ? [...new Set([...item.flags, index])]
        : item.flags.filter((item) => item !== index);
    }
  }

  private async expire(manager: EntityManager, item: LearningAttempt) {
    if (
      !item.resultAt &&
      item.deadline &&
      item.deadline.getTime() <= Date.now()
    )
      await this.grade(manager, item, item.deadline);
  }

  private async grade(manager: EntityManager, item: LearningAttempt, at: Date) {
    const outcomes = item.paper.map((question, index) => {
      const answer = item.answers[index];
      return !answer
        ? ("skipped" as const)
        : question.accepted.some(
              (value) => answerKey(answer) === answerKey(value),
            )
          ? ("correct" as const)
          : ("wrong" as const);
    });
    const score = item.paper.reduce(
      (sum, question, index) =>
        sum + (outcomes[index] === "correct" ? question.marks : 0),
      0,
    );
    const marks = item.paper.reduce((sum, question) => sum + question.marks, 0);
    const elapsed = Math.max(
      0,
      Math.floor((at.getTime() - item.createdAt.getTime()) / 1000) -
        item.pausedSeconds,
    );
    const old = await evidence(manager, item.student, item.course);
    item.resultAt = at;
    item.result = { score, marks, outcomes, elapsed, after: [] };
    try {
      const course = await this.store.course(item.course, manager),
        policy = await this.store.policy(item.course, manager);
      item.result.after = readiness(course, item.settings, policy.weights, [
        item,
        ...old,
      ]);
    } catch (error) {
      if (!(error instanceof NotFoundException)) throw error;
    }
    await manager.save(item);
    await this.store.streak(manager, item.student);
    if (item.kind === "quiz" && score / marks >= 0.5) {
      const seed = "quiz:" + item.course + ":" + item.topic;
      await this.store.award(
        manager,
        item.student,
        seed + ":lecture",
        "lecture",
        "Passed a lesson segment",
      );
      if (score / marks >= 0.7)
        await this.store.award(
          manager,
          item.student,
          seed + ":score",
          score / marks >= 0.9 ? "quizHigh" : "quizMid",
          "Quiz score bonus",
        );
      if (
        !old.some(
          (attempt) => attempt.kind === "quiz" && attempt.topic === item.topic,
        )
      )
        await this.store.award(
          manager,
          item.student,
          seed + ":first",
          "first",
          "First-attempt quiz pass",
        );
    }
    if (item.kind === "exam") {
      await this.store.award(
        manager,
        item.student,
        "mock:" + item.id,
        "mock",
        "Completed mock exam",
      );
      if ((overall(item.result.after) ?? 0) > (overall(item.before) ?? 100))
        await this.store.award(
          manager,
          item.student,
          "improved:" + item.id,
          "improved",
          "Improved mock exam readiness",
        );
    }
    if (item.kind === "quiz" || item.kind === "exam")
      await this.store.challenges(
        manager,
        item.student,
        item.course,
        item.kind,
      );
    if (item.kind === "revision" && outcomes[0] === "correct")
      await this.store.award(
        manager,
        item.student,
        "mistake:" + item.course + ":" + item.paper[0].key,
        "mistake",
        "Mastered a missed question",
      );
  }

  async mistakes(student: string, course: string) {
    const attempts = await evidence(this.store.db.manager, student, course);
    const latest = new Map<
      string,
      {
        attempt: string;
        index: number;
        question: ExamQuestion;
        answer: string | null;
      }
    >();
    for (const attempt of attempts.slice().reverse())
      attempt.paper.forEach((question, index) => {
        if (attempt.result!.outcomes[index] === "correct")
          latest.delete(question.key);
        else if (attempt.result!.outcomes[index] === "wrong")
          latest.set(question.key, {
            attempt: attempt.id,
            index,
            question,
            answer: attempt.answers[index] ?? null,
          });
      });
    return [...latest.values()].reverse();
  }

  async revise(student: string, courseId: string, input: Input) {
    const course = await this.store.course(courseId);
    const mistake = (await this.mistakes(student, courseId)).find(
      (item) => item.attempt === input.attempt && item.index === input.index,
    );
    if (!mistake) throw new NotFoundException("Unresolved mistake not found.");
    const item = mistake.question;
    const settings: ExamSettings = {
      course: courseId,
      topics: [item.topic],
      difficulty: "mixed",
      types: [item.type],
      date: null,
      duration: 5,
      marks: item.marks,
      preparation: 0,
      mode: "full",
      repeat: true,
      untimed: true,
    };
    return this.store.db.transaction("READ COMMITTED", async (manager) => {
      await this.store.lock(manager, student);
      return this.create(
        manager,
        student,
        course,
        settings,
        [item],
        [],
        "revision",
        item.topic,
        null,
      );
    });
  }

  private async sweep() {
    if (this.running) return;
    this.running = true;
    try {
      const attempts = await this.store.db.manager.find(LearningAttempt, {
        select: ["student", "id"],
        where: { resultAt: IsNull(), deadline: LessThanOrEqual(new Date()) },
        take: 30,
      });
      for (const attempt of attempts)
        await this.get(attempt.student, attempt.id);
    } catch {
      this.log.error("Assessment deadline processing failed and will retry.");
    } finally {
      this.running = false;
    }
  }
}

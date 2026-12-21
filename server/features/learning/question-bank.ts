import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from "@nestjs/common";
import { createHash } from "node:crypto";
import { In } from "typeorm";
import { str } from "../../shared/fields";
import { PreparedQuestion, SegmentMaterials } from "../lessons/lessons.model";
import { studyRequest } from "../study/study-client";
import {
  CourseInfo,
  LearningStore,
  choice,
  clean,
  integer,
} from "./learning.store";
import {
  difficulties,
  ExamQuestion,
  LearningQuestion,
  questionTypes,
  Input,
} from "./learning.model";

function key(value: string) {
  return createHash("sha256").update(value).digest("hex").slice(0, 32);
}
export const answerKey = (value: string) =>
  value
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/[.!?।]+$/u, "")
    .replace(/\s+/g, " ");

function lessonQuestion(
  course: CourseInfo,
  index: number,
  question: PreparedQuestion,
  source: ExamQuestion["source"],
): ExamQuestion | null {
  if (
    !question ||
    typeof question.prompt !== "string" ||
    question.prompt.length > 1000 ||
    !Array.isArray(question.options) ||
    question.options.length < 2 ||
    !question.options.every(
      (item) => typeof item === "string" && item.trim(),
    ) ||
    !Number.isInteger(question.correct) ||
    !question.options[question.correct] ||
    typeof question.explanation !== "string" ||
    !question.explanation.trim()
  )
    return null;
  return {
    key: key(course.id + ":" + index + ":" + clean(question.prompt)),
    topic: index,
    type: "mcq",
    difficulty: "medium",
    prompt: question.prompt,
    options: question.options,
    accepted: [question.options[question.correct]],
    explanation: question.explanation,
    marks: 1,
    source,
    timestamp: Math.max(
      course.segments[index].start ?? 0,
      Number(question.timestamp) || 0,
    ),
  };
}

@Injectable()
export class QuestionBank {
  constructor(private readonly store: LearningStore) {}

  async check(course: CourseInfo, index: number, generate = true) {
    const segment = course.segments[index];
    if (!segment) throw new BadRequestException("Choose a valid topic.");
    const cached = await this.store.db.manager.findOneBy(SegmentMaterials, {
      id: course.id + ":" + index,
      status: "ready",
    });
    const stored = cached?.quiz ?? segment.questions;
    let questions = (Array.isArray(stored) ? stored : []).flatMap((raw) => {
      const item = lessonQuestion(
        course,
        index,
        raw as PreparedQuestion,
        cached ? "ai" : "lesson",
      );
      return item ? [item] : [];
    });
    const transcript = cached?.transcript ?? segment.transcript;
    if (generate && questions.length === 0 && transcript?.trim()) {
      try {
        const response: unknown = await studyRequest("quiz", {
          transcript,
          title: segment.title,
        });
        if (Array.isArray(response))
          questions = response.flatMap((raw) => {
            const item = lessonQuestion(course, index, raw, "ai");
            return item ? [item] : [];
          });
      } catch (error) {
        if (
          !(
            error instanceof ServiceUnavailableException ||
            error instanceof BadRequestException
          )
        )
          throw error;
      }
    }
    if (questions.length === 0 && transcript?.trim())
      questions = this.cloze(course, index, transcript);
    return questions;
  }

  private cloze(course: CourseInfo, index: number, transcript: string) {
    const sentences =
      transcript.match(/[^.!?।\n]+[.!?।]?/gu)?.slice(0, 14) ?? [];
    const dictionary = [
      ...new Set(
        (transcript.match(/[\p{L}\p{M}]{4,}/gu) ?? []).map((word) =>
          word.toLowerCase(),
        ),
      ),
    ];
    return sentences.flatMap((sentence) => {
      const words = sentence.trim().match(/[\p{L}\p{M}]{4,}/gu) ?? [];
      if (words.length < 3) return [];
      const candidates = words.filter(
        (word) =>
          dictionary.filter(
            (item) =>
              item !== word.toLowerCase() &&
              !sentence.toLowerCase().includes(item),
          ).length >= 3,
      );
      return [...new Set(candidates)].slice(0, 3).flatMap((word) => {
        const alternatives = dictionary
          .filter(
            (item) =>
              item !== word.toLowerCase() &&
              !sentence.toLowerCase().includes(item),
          )
          .slice(0, 3);
        if (alternatives.length !== 3) return [];
        const prompt = sentence.trim().replace(new RegExp(word, "iu"), "____");
        const pos = word.length % 4;
        const options = [...alternatives];
        options.splice(pos, 0, word);
        return [
          {
            key: key(course.id + ":" + index + ":" + prompt),
            topic: index,
            type: "mcq" as const,
            difficulty: "easy" as const,
            prompt: "Complete the lesson statement: " + prompt,
            options,
            accepted: [word],
            explanation: sentence.trim(),
            timestamp: course.segments[index].start ?? 0,
            marks: 1,
            source: "lesson" as const,
          },
        ];
      });
    });
  }

  async bank(course: CourseInfo, indexes: number[]) {
    const teacher = await this.store.db.manager.findBy(LearningQuestion, {
      course: course.id,
      approved: true,
      topic: In(indexes),
    });
    const source = (
      await Promise.all(indexes.map((index) => this.check(course, index)))
    ).flat();
    const variants = source.flatMap((question, index) => {
      const correct = index % 2 === 0;
      const value = correct
        ? question.accepted[0]
        : question.options.find((option) => option !== question.accepted[0])!;
      return [
        question,
        {
          ...question,
          key: question.key + "-short",
          type: "short" as const,
          options: [],
        },
        {
          ...question,
          key: question.key + "-tf",
          type: "boolean" as const,
          prompt:
            "Is this answer correct? " +
            question.prompt +
            " Proposed answer: " +
            value,
          options: ["True", "False"],
          accepted: [correct ? "True" : "False"],
        },
      ];
    });
    return [...teacher.map((item) => item.question), ...variants];
  }

  async save(teacher: string, courseId: string, input: Input, id?: string) {
    const course = await this.store.owned(courseId, teacher);
    const db = this.store.db.manager;
    const previous = id
      ? await db.findOneBy(LearningQuestion, { id, course: course.id })
      : null;
    if (id && !previous) throw new BadRequestException("Question not found.");
    const topic = integer(input.topic, 0, course.segments.length - 1, "Topic");
    const type = choice(input.type, questionTypes, "question type"),
      difficulty = choice(input.difficulty, difficulties, "difficulty");
    const prompt = str(input.prompt, 900),
      explanation = str(input.explanation, 1400);
    const rawOptions = input.options;
    const options =
      type === "boolean"
        ? ["True", "False"]
        : type === "mcq" && Array.isArray(rawOptions)
          ? rawOptions.map((value) => str(value, 240))
          : [];
    const accepted = Array.isArray(input.accepted)
      ? input.accepted.map((value) => str(value, 240))
      : [];
    if (
      !accepted.length ||
      accepted.length > 8 ||
      (type !== "short" &&
        (options.length < 2 ||
          options.length > 6 ||
          new Set(options.map(answerKey)).size !== options.length ||
          accepted.length !== 1 ||
          !options.includes(accepted[0])))
    )
      throw new BadRequestException(
        "Provide distinct options and valid accepted answers.",
      );
    const from = course.segments[topic].start ?? 0,
      to = course.segments[topic].end ?? 86400;
    const question: ExamQuestion = {
      key:
        previous?.question.key ??
        key(course.id + ":" + topic + ":" + clean(prompt)),
      topic,
      type,
      difficulty,
      prompt,
      options,
      accepted,
      explanation,
      timestamp: integer(input.timestamp ?? from, from, to, "Timestamp"),
      marks: integer(input.marks, 1, 30, "Marks"),
      source: "teacher",
    };
    const saved = await db.save(LearningQuestion, {
      id: previous?.id,
      course: course.id,
      topic,
      approved: input.approved === true,
      question,
    });
    return saved;
  }

  async moderate(
    teacher: string,
    course: string,
    id: string,
    approved: boolean,
  ) {
    await this.store.owned(course, teacher);
    const updated = await this.store.db.manager.update(
      LearningQuestion,
      { course, id },
      { approved },
    );
    if (!updated.affected) throw new BadRequestException("Question not found.");
    return { ok: true };
  }
}

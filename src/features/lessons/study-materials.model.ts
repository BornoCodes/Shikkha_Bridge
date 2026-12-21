import type { Lesson, Question, Segment } from "./lesson.model";
import { api } from "../../shared/api";

export function generateAssignment(lesson: Lesson, token: string) {
  return api<string[]>(
    "/study/assignment",
    {
      lessonId: lesson.id,
      title: lesson.title,
      transcript: lesson.segments
        .map((item) => item.transcript)
        .join("\n")
        .slice(0, 60000),
    },
    token,
  );
}

export function videoTime(seconds: number) {
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}

export function quizFor(segment: Segment): Question[] {
  if (segment.questions) return segment.questions;
  const facts = segment.transcript.split(/(?<=[.!?])\s+/).filter(Boolean);
  const distractors = [
    "The segment introduces no new ideas.",
    "The result never depends on the starting conditions.",
    "There is no relationship between the concepts.",
  ];
  return Array.from({ length: 4 }, (_, i) => {
    const fact = facts[i % facts.length] ?? segment.title;
    const options = [...distractors];
    options.splice(i, 0, fact);
    return {
      prompt: [
        "Which statement describes the first main idea?",
        "Which detail does the lesson explain next?",
        "Which statement is supported by the segment?",
        "Which statement belongs in your revision notes?",
      ][i],
      options,
      correct: i,
      explanation: fact,
      timestamp: 0,
    };
  });
}

export const assignmentFor = (lesson: Lesson) => [
  "Broad question: Explain how the main ideas from " +
    lesson.title +
    " connect. Use examples from at least two segments to support your explanation.",
  "Short question: In two sentences, summarize the main idea of “" +
    lesson.segments[0].title +
    "”.",
];

import type { Lesson, Question } from "../lessons/lesson.model";
import { type State } from "../workspace/workspace.model";

export type ReviewError = {
  question: Question;
  choice: number;
  lesson: Lesson | undefined;
  segment: number;
};

function normalizePrompt(prompt: string): string {
  return String(prompt || "")
    .replace(/^question\s*\d+\s*[:.-]\s*/i, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function normalizeAnswer(question: Question): string {
  const ans = question.options?.[question.correct] ?? "";
  return String(ans).replace(/\s+/g, " ").trim().toLowerCase();
}

export function reviewErrors(state: State, catalog: Lesson[]): ReviewError[] {
  const byPrompt = new Map<string, ReviewError>();
  const seenLessonAnswers = new Set<string>();
  const source = state.attemptHistory?.length
    ? state.attemptHistory
    : state.attempts;

  for (const attempt of source) {
    const lesson = catalog.find((item) => item.id === attempt.lesson);
    for (let i = 0; i < attempt.questions.length; i++) {
      const question = attempt.questions[i];
      if (!question) continue;
      const promptKey = normalizePrompt(question.prompt);
      const ansKey = `${attempt.lesson}::${attempt.segment < 900 ? attempt.segment : "exam"}::${normalizeAnswer(question)}`;

      // If the student answered this exact question correctly on a later attempt, remove it from mistakes
      if (attempt.answers[i] === question.correct) {
        byPrompt.delete(promptKey);
        continue;
      }

      const existing = byPrompt.get(promptKey);
      // Skip if we already recorded a mistake for this exact same concept/answer in the same segment
      if (!existing && seenLessonAnswers.has(ansKey)) continue;

      const keepExistingSegment =
        existing &&
        existing.segment < 900 &&
        attempt.segment >= 900 &&
        existing.lesson;

      byPrompt.set(promptKey, {
        question,
        choice: attempt.answers[i],
        lesson: keepExistingSegment ? existing.lesson : lesson,
        segment: keepExistingSegment ? existing.segment : attempt.segment,
      });
      seenLessonAnswers.add(ansKey);
    }
  }

  return Array.from(byPrompt.values());
}

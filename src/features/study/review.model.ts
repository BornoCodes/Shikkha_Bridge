import type { Lesson } from "../lessons/lesson.model";
import { type State } from "../workspace/workspace.model";

export function reviewErrors(state: State, catalog: Lesson[]) {
  return (state.attemptHistory ?? state.attempts).flatMap((attempt) =>
    attempt.questions.flatMap((question, i) =>
      attempt.answers[i] === question.correct
        ? []
        : [
            {
              question,
              choice: attempt.answers[i],
              lesson: catalog.find((item) => item.id === attempt.lesson),
              segment: attempt.segment,
            },
          ],
    ),
  );
}

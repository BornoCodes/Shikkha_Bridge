import type { Props } from "../../app/page-props";

import { reviewErrors } from "./review.model";

export function Mistakes({ state, catalog, navigate }: Props) {
  const errors = reviewErrors(state, catalog);
  return (
    <div className="page-stack">
      <p>
        Revisit missed questions, explanations, and their lesson timestamps.
      </p>
      {errors.map(({ question, choice, lesson, segment }, i) => (
        <article className="panel" key={i}>
          <h3>{question.prompt}</h3>
          <p>Your answer · {question.options[choice] || "Unanswered"}</p>
          <p>Correct answer · {question.options[question.correct]}</p>
          <p>{question.explanation}</p>
          {lesson && (
            <button
              className="text-link"
              onClick={() =>
                navigate(
                  "lessons",
                  lesson.id +
                    "?segment=" +
                    segment +
                    "&time=" +
                    question.timestamp,
                )
              }
            >
              Review at {Math.floor(question.timestamp / 60)}:
              {String(question.timestamp % 60).padStart(2, "0")}
            </button>
          )}
        </article>
      ))}
      {!errors.length && (
        <div className="panel">Missed quiz questions will appear here.</div>
      )}
    </div>
  );
}

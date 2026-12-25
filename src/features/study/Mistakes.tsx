import { ArrowRight, BookOpen } from "lucide-react";
import type { Props } from "../../app/page-props";

import { reviewErrors } from "./review.model";

export function Mistakes({ state, catalog, navigate }: Props) {
  const errors = reviewErrors(state, catalog);
  return (
    <div className="page-stack">
      <p>
        Revisit missed questions, explanations, and the exact lesson segment and
        timestamp to review.
      </p>
      {errors.map(({ question, choice, lesson, segment }, i) => {
        const isMockExam = segment >= 900;
        const resolvedSegIdx =
          lesson && segment >= 0 && segment < lesson.segments.length
            ? segment
            : 0;
        const resolvedSeg = lesson?.segments[resolvedSegIdx];
        const tsMin = Math.floor(question.timestamp / 60);
        const tsSec = String(question.timestamp % 60).padStart(2, "0");
        const segmentLabel = resolvedSeg
          ? `Segment ${resolvedSegIdx + 1}: ${resolvedSeg.title}`
          : `Segment ${resolvedSegIdx + 1}`;

        return (
          <article className="panel form-stack" key={i}>
            <div className="panel-heading">
              <span className="week-pill">
                <BookOpen size={13} />{" "}
                {lesson
                  ? `${lesson.title} · ${segmentLabel}`
                  : isMockExam
                    ? "Mock Exam Mistake"
                    : segmentLabel}
              </span>
              {isMockExam && <span className="week-pill">From Mock Exam</span>}
            </div>
            <h3>{question.prompt}</h3>
            <p>
              <strong>Your answer:</strong>{" "}
              {question.options[choice] || "Unanswered"}
            </p>
            <p>
              <strong>Correct answer:</strong>{" "}
              {question.options[question.correct]}
            </p>
            <p>{question.explanation}</p>
            {lesson && (
              <button
                className="text-link"
                onClick={() =>
                  navigate(
                    "lessons",
                    lesson.id +
                      "?segment=" +
                      resolvedSegIdx +
                      "&time=" +
                      question.timestamp,
                  )
                }
              >
                Review at {segmentLabel} ({tsMin}:{tsSec}){" "}
                <ArrowRight size={14} />
              </button>
            )}
          </article>
        );
      })}
      {!errors.length && (
        <div className="panel">Missed quiz questions will appear here.</div>
      )}
    </div>
  );
}

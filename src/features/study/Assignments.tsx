import { useAssignmentsController } from "./useAssignmentsController";
import {
  Award,
  Check,
  Clock3,
  Download,
  LockKeyhole,
  X,
} from "lucide-react";
import { downloadDoc } from "../../shared/download-doc";
import type { Props } from "../../app/page-props";
import { done } from "../workspace/workspace.model";
import { QUESTION_TYPE_LABELS } from "./assignment.model";

export function Assignments({
  catalog,
  state,
  change,
  notice,
  session,
}: Props) {
  const {
    loading,
    pendingCourseIds,
    draftAnswers,
    submittingId,
    setAnswer,
    assignmentForLesson,
    submitStructuredAssignment,
  } = useAssignmentsController({
    catalog,
    change,
    notice,
    session,
  });

  return (
    <div className="page-stack">
      <p>
        Complete a lesson to unlock its teacher-approved AI assignment.
        Objective questions (MCQs and True/False) are automatically graded with
        instant marks and feedback.
      </p>
      {loading && <div className="panel">Loading approved assignments…</div>}

      {catalog.map((item) => {
        const completedLesson = done(state, item);
        const assignment = assignmentForLesson(item);
        const awaitingApproval = pendingCourseIds.includes(item.id);
        const submission = assignment?.submission || null;
        const answers = assignment ? draftAnswers[assignment.id] || {} : {};

        return (
          <article className="panel page-stack" key={item.id}>
            <div className="panel-heading">
              <div>
                <p className="subject">
                  {item.subject.toUpperCase()} · {item.teacher}
                </p>
                <h2>{assignment?.title || item.title}</h2>
              </div>
              {assignment && (
                <span className="week-pill">
                  {submission
                    ? `Score: ${submission.totalScore} / ${submission.totalMarks}`
                    : `${assignment.totalMarks} marks · ${assignment.questions.length} questions`}
                </span>
              )}
            </div>

            {!completedLesson ? (
              <p>
                <LockKeyhole size={14} className="inline" /> Complete the lesson
                segments to unlock this assignment.
              </p>
            ) : !assignment ? (
              <p>
                <Clock3 size={14} className="inline" />{" "}
                {awaitingApproval
                  ? "The AI-generated assignment is awaiting teacher review and approval before students can attempt it."
                  : "No teacher-approved assignment is published for this lesson yet."}
              </p>
            ) : (
              <>
                <div className="controls">
                  <button
                    type="button"
                    className="button outline"
                    onClick={() =>
                      downloadDoc(
                        assignment.title,
                        assignment.questions.map(
                          (q, i) =>
                            `${i + 1}. [${QUESTION_TYPE_LABELS[q.type]} · ${q.marks}m] ${q.prompt}` +
                            (q.options
                              ? "\n   " +
                                q.options
                                  .map(
                                    (opt, oi) =>
                                      `${String.fromCharCode(65 + oi)}) ${opt}`,
                                  )
                                  .join("  |  ")
                              : ""),
                        ),
                      )
                    }
                  >
                    <Download size={15} /> Download assignment (.docx)
                  </button>
                </div>

                {/* Submission Results Banner */}
                {submission && (
                  <section className="panel page-stack">
                    <div className="panel-heading">
                      <div>
                        <h3>
                          <Award size={17} className="inline" /> Assignment
                          Results & Feedback
                        </h3>
                        <p>{submission.overallFeedback}</p>
                      </div>
                      <span className="week-pill">
                        {Math.round(
                          (submission.totalScore /
                            Math.max(1, submission.totalMarks)) *
                            100,
                        )}
                        %
                      </span>
                    </div>
                    <div className="page-grid">
                      <div className="panel">
                        <p>Objective (Auto-Graded)</p>
                        <h3>
                          {submission.objectiveScore} /{" "}
                          {submission.objectiveTotal}
                        </h3>
                      </div>
                      <div className="panel">
                        <p>Written (Concept Feedback)</p>
                        <h3>
                          {submission.subjectiveScore} /{" "}
                          {submission.subjectiveTotal}
                        </h3>
                      </div>
                      <div className="panel">
                        <p>Total Score</p>
                        <h3>
                          {submission.totalScore} / {submission.totalMarks}
                        </h3>
                      </div>
                    </div>
                  </section>
                )}

                <form
                  className="form-stack"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void submitStructuredAssignment(assignment);
                  }}
                >
                  {assignment.questions.map((q, idx) => {
                    const grade = submission?.questionResults.find(
                      (r) => r.questionId === q.id,
                    );
                    const currentVal =
                      answers[q.id] !== undefined
                        ? answers[q.id]
                        : submission?.answers?.[q.id];

                    return (
                      <fieldset className="quiz-question form-stack" key={q.id}>
                        <legend>
                          {idx + 1}. {q.prompt}
                        </legend>
                        <div className="controls">
                          <span className="week-pill">
                            {QUESTION_TYPE_LABELS[q.type]}
                          </span>
                          <small>{q.marks} marks</small>
                          {grade && (
                            <span className="week-pill">
                              {grade.isObjective ? (
                                grade.correct ? (
                                  <>
                                    <Check size={13} /> Correct (
                                    {grade.earnedMarks}/{grade.maxMarks})
                                  </>
                                ) : (
                                  <>
                                    <X size={13} /> Incorrect (0/
                                    {grade.maxMarks})
                                  </>
                                )
                              ) : (
                                `Assessed: ${grade.earnedMarks}/${grade.maxMarks}`
                              )}
                            </span>
                          )}
                        </div>

                        {(q.type === "mcq" || q.type === "true_false") &&
                          q.options && (
                            <div className="form-stack">
                              {q.options.map((option, optIdx) => (
                                <label key={optIdx}>
                                  <input
                                    type="radio"
                                    name={`${assignment.id}-${q.id}`}
                                    checked={Number(currentVal) === optIdx}
                                    onChange={() =>
                                      setAnswer(assignment.id, q.id, optIdx)
                                    }
                                  />
                                  {option}
                                </label>
                              ))}
                            </div>
                          )}

                        {q.type !== "mcq" && q.type !== "true_false" && (
                          <textarea
                            rows={q.type === "short_answer" ? 2 : 4}
                            placeholder={
                              q.type === "short_answer"
                                ? "Write a concise 2–3 sentence answer…"
                                : q.type === "conceptual"
                                  ? "Explain the concept clearly using ideas from the video…"
                                  : "Apply the lesson concept to a concrete worked example…"
                            }
                            value={
                              typeof currentVal === "string" ? currentVal : ""
                            }
                            onChange={(e) =>
                              setAnswer(assignment.id, q.id, e.target.value)
                            }
                          />
                        )}

                        {grade && (
                          <div className="panel form-stack">
                            <p>
                              <strong>Feedback:</strong> {grade.feedback}
                            </p>
                            {grade.expectedAnswer && (
                              <p>
                                <strong>Model Answer:</strong>{" "}
                                {grade.expectedAnswer}
                              </p>
                            )}
                            {grade.explanation && (
                              <p>
                                <strong>Explanation:</strong>{" "}
                                {grade.explanation}
                              </p>
                            )}
                          </div>
                        )}
                      </fieldset>
                    );
                  })}

                  <button
                    className="button primary justify-self-start"
                    disabled={submittingId === assignment.id}
                  >
                    {submittingId === assignment.id
                      ? "Checking Answers & Calculating Marks…"
                      : submission
                        ? "Resubmit Assignment"
                        : "Submit Assignment for Grading"}
                  </button>
                </form>
              </>
            )}
          </article>
        );
      })}
    </div>
  );
}

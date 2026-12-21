import { useCallback, useEffect, useState } from "react";
import {
  Check,
  ClipboardList,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
} from "lucide-react";
import { api } from "../../shared/api";
import type { Props } from "../../app/page-props";
import {
  QUESTION_TYPE_LABELS,
  type AssignmentQuestion,
  type AssignmentQuestionType,
  type TeacherCourseAssignment,
} from "./assignment.model";

function blankQuestion(type: AssignmentQuestionType): AssignmentQuestion {
  const id = "q-" + Math.random().toString(36).slice(2, 7);
  if (type === "mcq") {
    return {
      id,
      type,
      prompt: "",
      marks: 2,
      options: ["Option A", "Option B", "Option C", "Option D"],
      correctIndex: 0,
      explanation: "",
    };
  }
  if (type === "true_false") {
    return {
      id,
      type,
      prompt: "",
      marks: 1,
      options: ["True", "False"],
      correctIndex: 0,
      explanation: "",
    };
  }
  return {
    id,
    type,
    prompt: "",
    marks: type === "application" ? 4 : type === "conceptual" ? 3 : 2,
    expectedAnswer: "",
    keywords: [],
    explanation: "",
  };
}

export function TeacherAssignments({ session, notice, navigate }: Props) {
  const [courses, setCourses] = useState<TeacherCourseAssignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [editingId, setEditingId] = useState("");
  const [editTitle, setEditTitle] = useState("");
  const [editQuestions, setEditQuestions] = useState<AssignmentQuestion[]>([]);

  const load = useCallback(async () => {
    if (!session) return;
    try {
      setCourses(
        await api<TeacherCourseAssignment[]>(
          "/assignments/teacher",
          undefined,
          session.token,
        ),
      );
    } catch (e) {
      notice(
        e instanceof Error ? e.message : "Could not load teacher assignments.",
      );
    } finally {
      setLoading(false);
    }
  }, [session, notice]);

  useEffect(() => {
    void load();
  }, [load]);

  if (session?.role !== "teacher" || !session.approved) {
    return (
      <div className="panel">An approved teacher account is required.</div>
    );
  }

  const startEditing = (course: TeacherCourseAssignment) => {
    if (!course.assignment) return;
    setEditingId(course.assignment.id);
    setEditTitle(course.assignment.title);
    setEditQuestions(
      course.assignment.questions.map((q) => ({
        ...q,
        options: q.options ? [...q.options] : undefined,
        keywords: q.keywords ? [...q.keywords] : undefined,
      })),
    );
  };

  const generate = async (courseId: string, regenerate = false) => {
    setBusyId(courseId);
    try {
      await api(
        `/assignments/generate/${courseId}`,
        { regenerate },
        session.token,
      );
      notice(
        regenerate
          ? "AI assignment regenerated as a draft for your review."
          : "AI assignment generated from the video transcript & summary! Review and approve it to publish to students.",
      );
      await load();
    } catch (err) {
      notice(
        err instanceof Error
          ? err.message
          : "Could not generate AI assignment.",
      );
    } finally {
      setBusyId("");
    }
  };

  const saveEdits = async (assignmentId: string, approve = false) => {
    setBusyId(assignmentId);
    try {
      await api(
        `/assignments/${assignmentId}`,
        {
          title: editTitle,
          questions: editQuestions,
          approve,
        },
        session.token,
        "PUT",
      );
      setEditingId("");
      notice(
        approve
          ? "Assignment saved, approved, and published to students!"
          : "Assignment draft saved.",
      );
      await load();
    } catch (err) {
      notice(err instanceof Error ? err.message : "Could not save changes.");
    } finally {
      setBusyId("");
    }
  };

  const toggleApproval = async (assignmentId: string, approve: boolean) => {
    setBusyId(assignmentId);
    try {
      await api(
        `/assignments/${assignmentId}/${approve ? "approve" : "unpublish"}`,
        {},
        session.token,
      );
      notice(
        approve
          ? "Assignment approved! Students can now complete and submit it."
          : "Assignment returned to draft for editing.",
      );
      await load();
    } catch (err) {
      notice(err instanceof Error ? err.message : "Action failed.");
    } finally {
      setBusyId("");
    }
  };

  const updateQ = (
    idx: number,
    patch: Partial<AssignmentQuestion>,
  ) => {
    setEditQuestions((prev) =>
      prev.map((q, i) => (i === idx ? { ...q, ...patch } : q)),
    );
  };

  return (
    <div className="page-stack">
      <div className="panel-heading">
        <p>
          Review and edit AI-generated assignments created from your video
          transcripts and summaries. Students can only access an assignment
          after you approve and publish it.
        </p>
        <button
          className="button outline"
          onClick={() => navigate("publish")}
        >
          Upload New Session
        </button>
      </div>

      {loading && <div className="panel">Loading assignments…</div>}
      {!loading && courses.length === 0 && (
        <div className="panel page-stack">
          <h2>No published lessons yet</h2>
          <p>
            Upload a recorded session video or publish a YouTube lesson first.
            AI will automatically create a draft assignment once the transcript
            and summary are ready.
          </p>
          <button
            className="button primary justify-self-start"
            onClick={() => navigate("publish")}
          >
            Publish Video Lesson
          </button>
        </div>
      )}

      {courses.map((course) => {
        const assignment = course.assignment;
        const isEditing = assignment && editingId === assignment.id;

        return (
          <article className="panel page-stack" key={course.courseId}>
            <div className="panel-heading">
              <div>
                <p className="subject">{course.subject.toUpperCase()}</p>
                <h2>{assignment?.title || course.courseTitle}</h2>
              </div>
              <span className="week-pill">
                {!assignment
                  ? "Not Generated Yet"
                  : assignment.status === "approved"
                    ? `Approved · ${assignment.totalMarks} marks`
                    : `Draft · Pending Your Approval`}
              </span>
            </div>

            {!assignment ? (
              <div className="controls">
                <button
                  type="button"
                  className="button primary"
                  disabled={busyId === course.courseId}
                  onClick={() => void generate(course.courseId, false)}
                >
                  <Sparkles size={15} />{" "}
                  {busyId === course.courseId
                    ? "Generating from Video Transcript & Summary…"
                    : "Generate AI Assignment"}
                </button>
              </div>
            ) : isEditing ? (
              <div className="form-stack">
                <label>
                  Assignment Title
                  <input
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    maxLength={160}
                  />
                </label>

                {editQuestions.map((q, idx) => (
                  <fieldset className="quiz-question form-stack" key={q.id}>
                    <legend>
                      Question {idx + 1} · {QUESTION_TYPE_LABELS[q.type]}
                    </legend>
                    <div className="segment-time-grid">
                      <label>
                        Question Type
                        <select
                          value={q.type}
                          onChange={(e) => {
                            const nextType = e.target
                              .value as AssignmentQuestionType;
                            const template = blankQuestion(nextType);
                            updateQ(idx, {
                              type: nextType,
                              options: template.options,
                              correctIndex: template.correctIndex,
                              expectedAnswer:
                                q.expectedAnswer ?? template.expectedAnswer,
                              keywords: q.keywords ?? template.keywords,
                            });
                          }}
                        >
                          {Object.entries(QUESTION_TYPE_LABELS).map(
                            ([k, label]) => (
                              <option key={k} value={k}>
                                {label}
                              </option>
                            ),
                          )}
                        </select>
                      </label>
                      <label>
                        Marks
                        <input
                          type="number"
                          min={1}
                          max={20}
                          value={q.marks}
                          onChange={(e) =>
                            updateQ(idx, {
                              marks: Math.max(1, Number(e.target.value) || 1),
                            })
                          }
                        />
                      </label>
                    </div>
                    <label>
                      Question Prompt
                      <textarea
                        rows={2}
                        value={q.prompt}
                        onChange={(e) =>
                          updateQ(idx, { prompt: e.target.value })
                        }
                      />
                    </label>

                    {q.type === "mcq" && q.options && (
                      <div className="form-stack">
                        {q.options.map((opt, optIdx) => (
                          <div className="controls" key={optIdx}>
                            <input
                              type="radio"
                              name={`correct-${q.id}`}
                              checked={q.correctIndex === optIdx}
                              onChange={() =>
                                updateQ(idx, { correctIndex: optIdx })
                              }
                            />
                            <input
                              className="flex-1"
                              value={opt}
                              onChange={(e) => {
                                const next = [...(q.options || [])];
                                next[optIdx] = e.target.value;
                                updateQ(idx, { options: next });
                              }}
                              placeholder={`Option ${optIdx + 1}`}
                            />
                          </div>
                        ))}
                      </div>
                    )}

                    {q.type === "true_false" && (
                      <div className="controls">
                        <label>
                          <input
                            type="radio"
                            name={`tf-${q.id}`}
                            checked={q.correctIndex === 0}
                            onChange={() => updateQ(idx, { correctIndex: 0 })}
                          />{" "}
                          True
                        </label>
                        <label>
                          <input
                            type="radio"
                            name={`tf-${q.id}`}
                            checked={q.correctIndex === 1}
                            onChange={() => updateQ(idx, { correctIndex: 1 })}
                          />{" "}
                          False
                        </label>
                      </div>
                    )}

                    {q.type !== "mcq" && q.type !== "true_false" && (
                      <>
                        <label>
                          Reference / Model Answer
                          <textarea
                            rows={2}
                            value={q.expectedAnswer || ""}
                            onChange={(e) =>
                              updateQ(idx, { expectedAnswer: e.target.value })
                            }
                          />
                        </label>
                        <label>
                          Key Concepts / Keywords (comma-separated for
                          auto-feedback)
                          <input
                            value={(q.keywords || []).join(", ")}
                            onChange={(e) =>
                              updateQ(idx, {
                                keywords: e.target.value
                                  .split(",")
                                  .map((s) => s.trim())
                                  .filter(Boolean),
                              })
                            }
                          />
                        </label>
                      </>
                    )}

                    <label>
                      Explanation / Feedback shown after submission
                      <input
                        value={q.explanation || ""}
                        onChange={(e) =>
                          updateQ(idx, { explanation: e.target.value })
                        }
                      />
                    </label>

                    {editQuestions.length > 1 && (
                      <button
                        type="button"
                        className="text-link justify-self-start"
                        onClick={() =>
                          setEditQuestions((prev) =>
                            prev.filter((_, i) => i !== idx),
                          )
                        }
                      >
                        <Trash2 size={14} /> Remove question
                      </button>
                    )}
                  </fieldset>
                ))}

                <div className="controls">
                  <button
                    type="button"
                    className="button outline"
                    onClick={() =>
                      setEditQuestions((prev) => [
                        ...prev,
                        blankQuestion("mcq"),
                      ])
                    }
                  >
                    <Plus size={14} /> Add MCQ
                  </button>
                  <button
                    type="button"
                    className="button outline"
                    onClick={() =>
                      setEditQuestions((prev) => [
                        ...prev,
                        blankQuestion("short_answer"),
                      ])
                    }
                  >
                    <Plus size={14} /> Add Written Question
                  </button>
                </div>

                <div className="controls">
                  <button
                    type="button"
                    className="button outline"
                    disabled={busyId === assignment.id}
                    onClick={() => void saveEdits(assignment.id, false)}
                  >
                    <Save size={15} /> Save Draft
                  </button>
                  <button
                    type="button"
                    className="button primary"
                    disabled={busyId === assignment.id}
                    onClick={() => void saveEdits(assignment.id, true)}
                  >
                    <Check size={15} /> Save & Approve for Students
                  </button>
                  <button
                    type="button"
                    className="button outline"
                    onClick={() => setEditingId("")}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <>
                <p>
                  {assignment.questions.length} questions ·{" "}
                  {assignment.objectiveMarks} objective marks (auto-checked) +{" "}
                  {assignment.totalMarks - assignment.objectiveMarks} written
                  marks · {course.submissionCount} student submission
                  {course.submissionCount === 1 ? "" : "s"}
                </p>

                <ol className="content-list">
                  {assignment.questions.map((q) => (
                    <li key={q.id}>
                      <strong>
                        [{QUESTION_TYPE_LABELS[q.type]} · {q.marks}m]
                      </strong>{" "}
                      {q.prompt}
                    </li>
                  ))}
                </ol>

                <div className="controls">
                  <button
                    type="button"
                    className="button outline"
                    onClick={() => startEditing(course)}
                  >
                    <ClipboardList size={15} /> Review & Edit Questions
                  </button>
                  {assignment.status === "draft" ? (
                    <button
                      type="button"
                      className="button primary"
                      disabled={busyId === assignment.id}
                      onClick={() => void toggleApproval(assignment.id, true)}
                    >
                      <Check size={15} /> Approve & Publish to Students
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="button outline"
                      disabled={busyId === assignment.id}
                      onClick={() => void toggleApproval(assignment.id, false)}
                    >
                      Move Back to Draft
                    </button>
                  )}
                  <button
                    type="button"
                    className="button outline"
                    disabled={busyId === course.courseId}
                    onClick={() => void generate(course.courseId, true)}
                  >
                    <RefreshCw size={14} /> Regenerate with AI
                  </button>
                </div>

                {course.submissions.length > 0 && (
                  <details>
                    <summary className="text-link cursor-pointer">
                      View student submissions ({course.submissions.length})
                    </summary>
                    <ul className="content-list">
                      {course.submissions.map((sub) => (
                        <li key={sub.id}>
                          <strong>{sub.studentName}</strong> — Total:{" "}
                          {sub.totalScore}/{sub.totalMarks} (Objective:{" "}
                          {sub.objectiveScore}/{sub.objectiveTotal}, Written:{" "}
                          {sub.subjectiveScore}/{sub.subjectiveTotal}) ·{" "}
                          {new Date(sub.submittedAt).toLocaleString()}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </>
            )}
          </article>
        );
      })}
    </div>
  );
}

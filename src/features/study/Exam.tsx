import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Check,
  Clock3,
  Flag,
  Play,
  Target,
  X,
} from "lucide-react";
import { api } from "../../shared/api";
import type { Props } from "../../app/page-props";

type TopicReadiness = {
  topic: string;
  score: number | null;
  label: "Weak" | "Moderate" | "Strong" | "Unassessed";
  confidence: string;
  attempts: number;
  unresolvedMistakes: number;
  suggestedHours: number;
};

type ReadinessResp = {
  overallReadiness: number;
  topics: TopicReadiness[];
  availableTopics: Array<{ course: string; topic: string }>;
};

type SimQuestion = {
  id: string;
  topic: string;
  type: "mcq" | "true_false" | "short_answer";
  difficulty: string;
  marks: number;
  prompt: string;
  options?: string[];
  source: string;
};

type GradedResult = {
  questionId: string;
  topic: string;
  type: string;
  prompt: string;
  studentAnswer: string | number | null;
  correct: boolean;
  skipped: boolean;
  earnedMarks: number;
  maxMarks: number;
  correctAnswer: string;
  explanation: string;
  lessonId?: string;
  videoTimestamp?: number;
};

type SimSession = {
  id: string;
  title: string;
  mode: string;
  difficulty: string;
  durationMinutes: number;
  untimed: boolean;
  totalMarks: number;
  questions: SimQuestion[];
  answers: Record<string, string | number>;
  flaggedIds: string[];
  status: "in_progress" | "submitted";
  expiresAt: string | null;
  score: number | null;
  percentage: number | null;
  predictedRange: string | null;
  readinessBefore: number | null;
  readinessAfter: number | null;
  topicBreakdown: Array<{
    topic: string;
    correct: number;
    wrong: number;
    skipped: number;
    accuracy: number;
  }> | null;
  results: GradedResult[] | null;
  nextStudyPlan: Array<{
    topic: string;
    accuracy: number;
    recommendedHours: number;
    action: string;
  }> | null;
  wrongMistakes?: Array<{
    lesson: string;
    prompt: string;
    options: string[];
    correct: number;
    explanation: string;
    timestamp: number;
    picked: number;
  }>;
  starsAwarded?: number;
};

const DEFAULT_TOPICS = [
  "Solving Linear Equations",
  "Photosynthesis Essentials",
  "Writing Persuasive Paragraphs",
];

export function Exam({ state, change, session, notice, navigate }: Props) {
  const [selectedTopics, setSelectedTopics] = useState<string[]>(DEFAULT_TOPICS);
  const [customSyllabus, setCustomSyllabus] = useState("");
  const [durationMinutes, setDurationMinutes] = useState(15);
  const [prepHours, setPrepHours] = useState(6);
  const [difficulty, setDifficulty] = useState<"easy" | "medium" | "hard" | "mix">("mix");
  const [untimed, setUntimed] = useState(false);
  const [qTypes, setQTypes] = useState<string[]>([
    "mcq",
    "true_false",
    "short_answer",
  ]);
  const [readiness, setReadiness] = useState<ReadinessResp | null>(null);
  const [activeExam, setActiveExam] = useState<SimSession | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string | number>>({});
  const [flagged, setFlagged] = useState<string[]>([]);
  const [now, setNow] = useState(Date.now());
  const [history, setHistory] = useState<SimSession[]>([]);
  const [busy, setBusy] = useState(false);

  const mergedTopics = () => {
    const pasted = customSyllabus
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    return [...new Set([...selectedTopics, ...pasted])];
  };

  const loadHistory = useCallback(async () => {
    if (!session || session.role !== "student") return;
    try {
      setHistory(
        await api<SimSession[]>("/exam-sim/history", undefined, session.token),
      );
    } catch {
      /* ignore */
    }
  }, [session]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  // Countdown timer & auto-submit when time expires
  useEffect(() => {
    if (!activeExam || activeExam.status !== "in_progress" || activeExam.untimed)
      return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [activeExam]);

  const submitExam = useCallback(
    async (examToSubmit?: SimSession) => {
      const target = examToSubmit || activeExam;
      if (!target || !session || target.status === "submitted") return;
      setBusy(true);
      try {
        const graded = await api<SimSession>(
          `/exam-sim/${target.id}/submit`,
          { answers },
          session.token,
        );
        setActiveExam(graded);
        // Automatically add wrong MCQ answers to the student's Mistake Notebook (deduplicated)
        if (graded.wrongMistakes?.length) {
          change((s) => {
            const existingPrompts = new Set(
              (s.attemptHistory ?? s.attempts).flatMap((a) =>
                a.questions.map((q) => q.prompt.trim().toLowerCase()),
              ),
            );
            const freshMistakes = graded.wrongMistakes!.filter((m) => {
              const key = m.prompt.trim().toLowerCase();
              if (existingPrompts.has(key)) return false;
              existingPrompts.add(key);
              return true;
            });
            if (!freshMistakes.length) return s;
            const newAttempts = freshMistakes.map((m, idx) => ({
              lesson: m.lesson,
              segment: 900 + idx,
              answers: [m.picked],
              score: 0,
              questions: [
                {
                  prompt: m.prompt,
                  options: m.options,
                  correct: m.correct,
                  explanation: m.explanation,
                  timestamp: m.timestamp,
                },
              ],
              completedAt: new Date().toISOString(),
            }));
            return {
              ...s,
              attempts: [...s.attempts, ...newAttempts],
              attemptHistory: [
                ...(s.attemptHistory ?? s.attempts),
                ...newAttempts,
              ],
            };
          });
        }
        notice(
          graded.starsAwarded
            ? `Mock exam graded: ${graded.percentage}%! +${graded.starsAwarded} ★ earned.`
            : `Mock exam graded: ${graded.percentage}%!`,
        );
        await loadHistory();
      } catch (err) {
        notice(err instanceof Error ? err.message : "Could not submit exam.");
      } finally {
        setBusy(false);
      }
    },
    [activeExam, answers, session, change, notice, loadHistory],
  );

  useEffect(() => {
    if (
      activeExam &&
      activeExam.status === "in_progress" &&
      !activeExam.untimed &&
      activeExam.expiresAt &&
      now >= Date.parse(activeExam.expiresAt)
    ) {
      void submitExam(activeExam);
    }
  }, [now, activeExam, submitExam]);

  // Continuous autosave on answer or flag changes
  useEffect(() => {
    if (!activeExam || activeExam.status !== "in_progress" || !session) return;
    const timer = setTimeout(() => {
      void api(
        `/exam-sim/${activeExam.id}/autosave`,
        { answers, flaggedIds: flagged },
        session.token,
        "PATCH",
      ).catch(() => {});
    }, 500);
    return () => clearTimeout(timer);
  }, [answers, flagged, activeExam, session]);

  const estimateReadiness = async () => {
    if (!session) {
      notice("Sign in as a student to run server-graded readiness & mock exams.");
      return;
    }
    setBusy(true);
    try {
      const res = await api<ReadinessResp>(
        "/exam-sim/readiness",
        { topics: mergedTopics(), prepHours },
        session.token,
      );
      setReadiness(res);
    } catch (e) {
      notice(e instanceof Error ? e.message : "Could not estimate readiness.");
    } finally {
      setBusy(false);
    }
  };

  const startMockExam = async (mode: "full" | "weak_only" | "quick_10") => {
    if (!session) {
      notice("Sign in as a student to start a timed mock exam.");
      return;
    }
    setBusy(true);
    try {
      const started = await api<SimSession>(
        "/exam-sim/start",
        {
          mode,
          difficulty,
          topics: mergedTopics(),
          questionTypes: qTypes,
          durationMinutes,
          prepHours,
          untimed,
        },
        session.token,
      );
      setActiveExam(started);
      setCurrentIdx(0);
      setAnswers({});
      setFlagged([]);
      setNow(Date.now());
    } catch (e) {
      notice(e instanceof Error ? e.message : "Could not generate mock exam.");
    } finally {
      setBusy(false);
    }
  };

  if (!session) {
    return (
      <div className="panel page-stack">
        <h2>Exam Question Simulator</h2>
        <p>
          Sign in as a student to estimate topic readiness from your real quiz
          performance ({state.attempts.length} recorded quizzes) and take
          server-timed, auto-graded mock exams.
        </p>
      </div>
    );
  }

  // ==================== EXAM TAKING VIEW ====================
  if (activeExam && activeExam.status === "in_progress") {
    const q = activeExam.questions[currentIdx];
    const remainingSec =
      activeExam.untimed || !activeExam.expiresAt
        ? null
        : Math.max(0, Math.ceil((Date.parse(activeExam.expiresAt) - now) / 1000));
    const mm = remainingSec !== null ? Math.floor(remainingSec / 60) : 0;
    const ss = remainingSec !== null ? remainingSec % 60 : 0;
    const isFlagged = flagged.includes(q.id);

    return (
      <div className="page-stack">
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>{activeExam.title}</h2>
              <p>
                {activeExam.questions.length} questions · Total{" "}
                {activeExam.totalMarks} marks · Answers autosave continuously
              </p>
            </div>
            <span className="week-pill">
              <Clock3 size={14} />{" "}
              {remainingSec !== null
                ? `${mm}:${String(ss).padStart(2, "0")} left`
                : "Untimed Practice"}
            </span>
          </div>

          {/* Question Navigator */}
          <div className="controls mt-2">
            {activeExam.questions.map((item, idx) => {
              const answered =
                answers[item.id] !== undefined && answers[item.id] !== "";
              const flg = flagged.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  className={
                    "button " + (idx === currentIdx ? "primary" : "outline")
                  }
                  onClick={() => setCurrentIdx(idx)}
                >
                  {idx + 1}
                  {flg ? "⚑" : answered ? "✓" : ""}
                </button>
              );
            })}
          </div>
        </section>

        <article className="panel form-stack">
          <div className="panel-heading">
            <div>
              <p className="subject">
                {q.topic.toUpperCase()} · {q.difficulty.toUpperCase()} ·{" "}
                {q.marks} marks
                {q.source === "ai" ? " · AI-Generated" : ""}
              </p>
              <h3>
                Question {currentIdx + 1}: {q.prompt}
              </h3>
            </div>
            <button
              type="button"
              className={"button " + (isFlagged ? "primary" : "outline")}
              onClick={() =>
                setFlagged((prev) =>
                  prev.includes(q.id)
                    ? prev.filter((id) => id !== q.id)
                    : [...prev, q.id],
                )
              }
            >
              <Flag size={14} /> {isFlagged ? "Flagged" : "Flag for Review"}
            </button>
          </div>

          {(q.type === "mcq" || q.type === "true_false") && q.options ? (
            <div className="exam-mcq-list" role="radiogroup" aria-label={q.prompt}>
              {q.options.map((opt, idx) => {
                const selected = answers[q.id] !== undefined && Number(answers[q.id]) === idx;
                const letter = String.fromCharCode(65 + idx);
                return (
                  <label
                    className={"exam-mcq-option" + (selected ? " selected" : "")}
                    key={idx}
                  >
                    <input
                      className="exam-mcq-input"
                      type="radio"
                      name={`sim-${q.id}`}
                      checked={selected}
                      onChange={() =>
                        setAnswers((prev) => ({ ...prev, [q.id]: idx }))
                      }
                    />
                    <span className="exam-mcq-radio" aria-hidden="true">
                      <span className="exam-mcq-dot" />
                    </span>
                    <span className="exam-mcq-letter">{letter}</span>
                    <span className="exam-mcq-text">{opt}</span>
                  </label>
                );
              })}
            </div>
          ) : (
            <textarea
              rows={4}
              placeholder="Write your short answer…"
              value={String(answers[q.id] || "")}
              onChange={(e) =>
                setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
              }
            />
          )}

          <div className="controls">
            <button
              type="button"
              className="button outline"
              disabled={currentIdx === 0}
              onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
            >
              <ArrowLeft size={14} /> Previous
            </button>
            {currentIdx < activeExam.questions.length - 1 ? (
              <button
                type="button"
                className="button primary"
                onClick={() => setCurrentIdx((i) => i + 1)}
              >
                Next <ArrowRight size={14} />
              </button>
            ) : (
              <button
                type="button"
                className="button coral"
                disabled={busy}
                onClick={() => void submitExam()}
              >
                {busy ? "Grading on Server…" : "Submit Mock Exam"}
              </button>
            )}
          </div>
        </article>
      </div>
    );
  }

  // ==================== RESULTS VIEW ====================
  if (activeExam && activeExam.status === "submitted") {
    return (
      <div className="page-stack">
        <section className="panel page-stack">
          <div className="panel-heading">
            <div>
              <h2>
                <Award size={20} className="inline" /> {activeExam.title} —
                Results
              </h2>
              <p>
                Estimated exam score range:{" "}
                <strong>{activeExam.predictedRange}</strong> (estimate based on
                this mock exam)
              </p>
            </div>
            <button
              className="button outline"
              onClick={() => setActiveExam(null)}
            >
              New Simulation
            </button>
          </div>
          <div className="page-grid">
            <article className="panel">
              <p>Score</p>
              <h2>
                {activeExam.score} / {activeExam.totalMarks} (
                {activeExam.percentage}%)
              </h2>
            </article>
            <article className="panel">
              <p>Readiness Before → After</p>
              <h2>
                {activeExam.readinessBefore ?? 0}% →{" "}
                {activeExam.readinessAfter ?? activeExam.percentage}%
              </h2>
            </article>
          </div>

          {activeExam.topicBreakdown && (
            <>
              <h3>Per-Topic Breakdown</h3>
              <div className="page-grid">
                {activeExam.topicBreakdown.map((tb) => (
                  <article className="panel" key={tb.topic}>
                    <strong>{tb.topic}</strong>
                    <p>
                      Accuracy: <strong>{tb.accuracy}%</strong> · ✓ {tb.correct}{" "}
                      · ✗ {tb.wrong} · Skipped {tb.skipped}
                    </p>
                  </article>
                ))}
              </div>
            </>
          )}

          {activeExam.nextStudyPlan && activeExam.nextStudyPlan.length > 0 && (
            <>
              <h3>Suggested Next-Step Study Plan</h3>
              <ul className="content-list">
                {activeExam.nextStudyPlan.map((step) => (
                  <li key={step.topic}>
                    <strong>
                      {step.topic} ({step.recommendedHours}h):
                    </strong>{" "}
                    {step.action}
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        <section className="panel page-stack">
          <h2>Answer Review & Video Explanations</h2>
          {(activeExam.results || []).map((r, i) => (
            <article className="panel form-stack" key={r.questionId}>
              <div className="panel-heading">
                <h3>
                  {i + 1}. {r.prompt}
                </h3>
                <span className="week-pill">
                  {r.correct ? (
                    <>
                      <Check size={13} /> {r.earnedMarks}/{r.maxMarks}
                    </>
                  ) : (
                    <>
                      <X size={13} /> {r.earnedMarks}/{r.maxMarks}
                    </>
                  )}
                </span>
              </div>
              <p>
                <strong>Correct Answer:</strong> {r.correctAnswer}
              </p>
              <p>{r.explanation}</p>
              {r.lessonId && (
                <button
                  type="button"
                  className="text-link justify-self-start"
                  onClick={() =>
                    navigate(
                      "lessons",
                      `${r.lessonId}?segment=0&time=${r.videoTimestamp || 0}`,
                    )
                  }
                >
                  <Play size={13} /> Watch explanation in video (
                  {r.videoTimestamp || 0}s)
                </button>
              )}
            </article>
          ))}
        </section>
      </div>
    );
  }

  // ==================== SETUP & READINESS DASHBOARD ====================
  return (
    <div className="page-stack">
      <section className="panel form-stack">
        <h2>
          <Target size={18} className="inline" /> Exam Question Simulator Setup
        </h2>
        <p>
          Select syllabus topics, available study hours, and exam settings. Your
          past quiz attempts and Mistake Notebook are pulled in automatically.
        </p>

        <div>
          <p>
            <strong>Select Syllabus Topics</strong>
          </p>
          <div className="controls mt-1">
            {DEFAULT_TOPICS.map((topic) => (
              <button
                key={topic}
                type="button"
                className={
                  "button " +
                  (selectedTopics.includes(topic) ? "primary" : "outline")
                }
                onClick={() =>
                  setSelectedTopics((prev) =>
                    prev.includes(topic)
                      ? prev.filter((t) => t !== topic)
                      : [...prev, topic],
                  )
                }
              >
                {selectedTopics.includes(topic) && <Check size={13} />} {topic}
              </button>
            ))}
          </div>
        </div>

        <label>
          Additional / Pasted Syllabus Topics (optional, comma or newline
          separated)
          <textarea
            rows={2}
            value={customSyllabus}
            onChange={(e) => setCustomSyllabus(e.target.value)}
            placeholder="e.g., Quadratic Equations, Cell Respiration"
          />
        </label>

        <div className="segment-time-grid">
          <label>
            Available Preparation Time (hours)
            <input
              type="number"
              min={1}
              max={100}
              value={prepHours}
              onChange={(e) => setPrepHours(Number(e.target.value) || 6)}
            />
          </label>
          <label>
            Mock Exam Duration (minutes)
            <input
              type="number"
              min={5}
              max={180}
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(Number(e.target.value) || 15)}
            />
          </label>
          <label>
            Difficulty
            <select
              value={difficulty}
              onChange={(e) =>
                setDifficulty(e.target.value as "easy" | "medium" | "hard" | "mix")
              }
            >
              <option value="mix">Mixed Difficulty</option>
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
          </label>
        </div>

        <div className="controls">
          {(
            [
              ["mcq", "MCQ"],
              ["true_false", "True / False"],
              ["short_answer", "Short Answer"],
            ] as const
          ).map(([t, label]) => (
            <label className="controls" key={t}>
              <input
                type="checkbox"
                checked={qTypes.includes(t)}
                onChange={(e) =>
                  setQTypes((prev) =>
                    e.target.checked
                      ? [...prev, t]
                      : prev.length > 1
                        ? prev.filter((x) => x !== t)
                        : prev,
                  )
                }
              />
              {label}
            </label>
          ))}
          <label className="controls">
            <input
              type="checkbox"
              checked={untimed}
              onChange={(e) => setUntimed(e.target.checked)}
            />
            Untimed Practice Mode
          </label>
        </div>

        <div className="controls">
          <button
            type="button"
            className="button primary"
            disabled={busy}
            onClick={() => void estimateReadiness()}
          >
            Estimate Topic Readiness
          </button>
          <button
            type="button"
            className="button coral"
            disabled={busy}
            onClick={() => void startMockExam("full")}
          >
            Generate Full Mock Exam
          </button>
          <button
            type="button"
            className="button outline"
            disabled={busy}
            onClick={() => void startMockExam("weak_only")}
          >
            Weak-Topics Only
          </button>
          <button
            type="button"
            className="button outline"
            disabled={busy}
            onClick={() => void startMockExam("quick_10")}
          >
            Quick Test (10q)
          </button>
        </div>
      </section>

      {/* READINESS DASHBOARD */}
      {readiness && (
        <section className="panel page-stack">
          <div className="panel-heading">
            <div>
              <h2>Topic Readiness Dashboard</h2>
              <p>
                Calculated automatically from your recent quizzes, mock exams,
                and Mistake Notebook.
              </p>
            </div>
            <span className="week-pill">
              Overall Readiness: {readiness.overallReadiness}%
            </span>
          </div>
          {readiness.topics.map((t) => (
            <div className="panel form-stack" key={t.topic}>
              <div className="panel-heading">
                <strong>{t.topic}</strong>
                <span className="week-pill">
                  {t.label}
                  {t.score !== null ? ` · ${t.score}%` : ""} · Suggested{" "}
                  {t.suggestedHours}h
                </span>
              </div>
              <div className="bar">
                <span style={{ width: `${t.score ?? 10}%` }} />
              </div>
              <small>
                {t.confidence} · {t.attempts} attempt(s) · {t.unresolvedMistakes}{" "}
                missed item(s)
              </small>
            </div>
          ))}
        </section>
      )}

      {/* PAST MOCK EXAM HISTORY */}
      {history.length > 0 && (
        <section className="panel page-stack">
          <h2>Mock Exam History</h2>
          {history.map((h) => (
            <div className="event" key={h.id}>
              <span>
                <b>{h.title}</b>
                <small>
                  Predicted: {h.predictedRange} · Readiness {h.readinessBefore}%
                  → {h.readinessAfter}%
                </small>
              </span>
              <span className="week-pill">
                {h.score}/{h.totalMarks} ({h.percentage}%)
              </span>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  BookOpen,
  CalendarDays,
  Check,
  ClipboardList,
  Play,
  Target,
} from "lucide-react";
import { api } from "../../shared/api";
import { field } from "../../shared/forms";
import type { Props } from "../../app/page-props";

type TrackerData = {
  overallProgress: number;
  classAverageProgress: number;
  minAttendancePct: number;
  weights: {
    attendance: number;
    quizzes: number;
    assignments: number;
    lectures: number;
  };
  needsAttention: string[];
  guardianWeeklySummary: boolean;
  attendance: {
    held: number;
    attended: number;
    missed: number;
    pct: number;
    belowMinimum: boolean;
    sessionsToRecover: number;
    records: Array<{
      id: string;
      course: string;
      sessionTitle: string;
      sessionDate: string;
      status: string;
      note: string;
    }>;
    leaveRequests: Array<{
      id: string;
      course: string;
      sessionDate: string;
      reason: string;
      status: string;
    }>;
  };
  quizzes: {
    count: number;
    avgPct: number;
    bestPct: number;
    records: Array<{
      lesson: string;
      segment: number;
      score: number;
      total: number;
      pct: number;
      passed: boolean;
      date: string;
    }>;
  };
  assignments: {
    submitted: number;
    total: number;
    pct: number;
    records: Array<{
      id: string;
      title: string;
      course: string;
      totalMarks: number;
      status: string;
      score: number | null;
      submittedAt: string | null;
      onTime: boolean;
    }>;
  };
  lectures: {
    completedSegments: number;
    totalSegments: number;
    pct: number;
    watchMinutes: number;
    continueLesson: { id: string; title: string; course: string } | null;
    records: Array<{
      id: string;
      title: string;
      course: string;
      completedSegments: number;
      totalSegments: number;
      pct: number;
      status: string;
    }>;
  };
};

export function StudentTrackers({ session, notice, navigate }: Props) {
  const [data, setData] = useState<TrackerData | null>(null);
  const [tab, setTab] = useState<
    "overview" | "attendance" | "quizzes" | "assignments" | "lectures"
  >("overview");
  const [courseFilter, setCourseFilter] = useState("all");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!session || session.role !== "student") return;
    try {
      setData(
        await api<TrackerData>("/trackers/student", undefined, session.token),
      );
    } catch {
      /* ignore */
    }
  }, [session]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!session) {
    return (
      <div className="panel">
        <h2>Academic Trackers</h2>
        <p>
          Sign in as a student to view your server-verified Attendance, Quiz,
          Assignment, and Lectures-Completed trackers.
        </p>
      </div>
    );
  }

  const submitLeave = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    setBusy(true);
    try {
      await api(
        "/trackers/leave-request",
        {
          course: field(fd, "course"),
          sessionDate: field(fd, "sessionDate"),
          reason: field(fd, "reason"),
          proofNote: field(fd, "proofNote"),
        },
        session.token,
      );
      form.reset();
      notice("Absence leave request submitted to teacher.");
      await load();
    } catch (err) {
      notice(err instanceof Error ? err.message : "Could not submit request.");
    } finally {
      setBusy(false);
    }
  };

  const toggleGuardian = async () => {
    if (!data) return;
    try {
      await api(
        "/trackers/guardian-pref",
        { enabled: !data.guardianWeeklySummary },
        session.token,
        "PATCH",
      );
      await load();
      notice(
        !data.guardianWeeklySummary
          ? "Weekly guardian progress summary enabled."
          : "Weekly guardian progress summary disabled.",
      );
    } catch {
      /* ignore */
    }
  };

  if (!data) return <div className="panel">Loading academic trackers…</div>;

  const courses = [
    ...new Set([
      ...data.attendance.records.map((r) => r.course),
      ...data.lectures.records.map((r) => r.course),
    ]),
  ];

  return (
    <div className="page-stack">
      <div className="panel-heading">
        <div className="controls">
          {(
            [
              ["overview", "Overview"],
              ["attendance", "Attendance"],
              ["quizzes", "Quizzes"],
              ["assignments", "Assignments"],
              ["lectures", "Lectures"],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              className={"button " + (tab === k ? "primary" : "outline")}
              onClick={() => setTab(k)}
            >
              {label}
            </button>
          ))}
        </div>
        <select
          aria-label="Filter by course"
          value={courseFilter}
          onChange={(e) => setCourseFilter(e.target.value)}
        >
          <option value="all">All Courses</option>
          {courses.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {/* OVERVIEW */}
      {tab === "overview" && (
        <div className="page-stack">
          <div className="page-grid">
            <article className="panel">
              <p>Overall Weighted Progress</p>
              <h2>{data.overallProgress}%</h2>
              <small>Class avg (anonymous): {data.classAverageProgress}%</small>
            </article>
            <article className="panel">
              <p>Attendance</p>
              <h2>{data.attendance.pct}%</h2>
              <small>
                {data.attendance.attended}/{data.attendance.held} sessions
              </small>
            </article>
            <article className="panel">
              <p>Quizzes Avg</p>
              <h2>{data.quizzes.avgPct}%</h2>
              <small>{data.quizzes.count} completed</small>
            </article>
            <article className="panel">
              <p>Assignments</p>
              <h2>{data.assignments.pct}%</h2>
              <small>
                {data.assignments.submitted}/{data.assignments.total} submitted
              </small>
            </article>
            <article className="panel">
              <p>Lectures Completed</p>
              <h2>{data.lectures.pct}%</h2>
              <small>
                {data.lectures.completedSegments}/{data.lectures.totalSegments}{" "}
                segments
              </small>
            </article>
          </div>

          {data.needsAttention.length > 0 && (
            <section className="panel page-stack">
              <h2>
                <AlertTriangle size={17} className="inline" /> Needs Attention
              </h2>
              <ul className="content-list">
                {data.needsAttention.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </section>
          )}

          <section className="panel">
            <label className="controls">
              <input
                type="checkbox"
                checked={data.guardianWeeklySummary}
                onChange={() => void toggleGuardian()}
              />
              Enable weekly progress summary email for parent / guardian
            </label>
          </section>
        </div>
      )}

      {/* 1. ATTENDANCE TRACKER */}
      {tab === "attendance" && (
        <div className="page-stack">
          <section className="panel page-stack">
            <div className="panel-heading">
              <h2>
                <CalendarDays size={18} className="inline" /> Attendance Tracker
              </h2>
              <span className="week-pill">
                {data.attendance.pct}% (Min {data.minAttendancePct}%)
              </span>
            </div>
            {data.attendance.belowMinimum && (
              <p>
                ⚠ Attendance is below {data.minAttendancePct}%. Attend{" "}
                <strong>{data.attendance.sessionsToRecover}</strong> more
                session(s) in a row to recover.
              </p>
            )}
            <div className="page-grid">
              <div className="panel">
                <p>Sessions Held</p>
                <h3>{data.attendance.held}</h3>
              </div>
              <div className="panel">
                <p>Attended / Excused</p>
                <h3>{data.attendance.attended}</h3>
              </div>
              <div className="panel">
                <p>Missed</p>
                <h3>{data.attendance.missed}</h3>
              </div>
            </div>
            {data.attendance.records
              .filter((r) => courseFilter === "all" || r.course === courseFilter)
              .map((rec) => (
                <div className="event" key={rec.id}>
                  <span>
                    <b>{rec.sessionTitle}</b>
                    <small>
                      {rec.course} · {rec.sessionDate} · {rec.note}
                    </small>
                  </span>
                  <span className="week-pill">{rec.status.toUpperCase()}</span>
                </div>
              ))}
          </section>

          <form
            className="panel form-stack"
            onSubmit={(e) => void submitLeave(e)}
          >
            <h3>Submit Absence Reason / Leave Request</h3>
            <div className="segment-time-grid">
              <label>
                Course
                <input name="course" defaultValue="Mathematics" required />
              </label>
              <label>
                Session Date
                <input
                  type="date"
                  name="sessionDate"
                  defaultValue={new Date().toISOString().slice(0, 10)}
                  required
                />
              </label>
            </div>
            <label>
              Reason
              <input
                name="reason"
                required
                placeholder="e.g., Medical appointment"
              />
            </label>
            <label>
              Proof / Note (optional)
              <input name="proofNote" placeholder="Doctor's note reference" />
            </label>
            <button
              className="button primary justify-self-start"
              disabled={busy}
            >
              Submit Leave Request
            </button>
          </form>
        </div>
      )}

      {/* 2. QUIZ TRACKER */}
      {tab === "quizzes" && (
        <section className="panel page-stack">
          <div className="panel-heading">
            <h2>
              <Target size={18} className="inline" /> Quiz Tracker
            </h2>
            <button
              className="button outline"
              onClick={() => navigate("mistakes")}
            >
              Open Mistake Notebook
            </button>
          </div>
          <div className="page-grid">
            <div className="panel">
              <p>Quizzes Taken</p>
              <h3>{data.quizzes.count}</h3>
            </div>
            <div className="panel">
              <p>Average Score</p>
              <h3>{data.quizzes.avgPct}%</h3>
            </div>
            <div className="panel">
              <p>Best Score</p>
              <h3>{data.quizzes.bestPct}%</h3>
            </div>
          </div>
          {data.quizzes.records.map((q, i) => (
            <div className="event" key={i}>
              <span>
                <b>
                  {q.lesson} · Segment {q.segment + 1}
                </b>
                <small>{new Date(q.date).toLocaleDateString()}</small>
              </span>
              <span className="week-pill">
                {q.score}/{q.total} ({q.pct}%) · {q.passed ? "Pass" : "Review"}
              </span>
            </div>
          ))}
        </section>
      )}

      {/* 3. ASSIGNMENT TRACKER */}
      {tab === "assignments" && (
        <section className="panel page-stack">
          <div className="panel-heading">
            <h2>
              <ClipboardList size={18} className="inline" /> Assignment Tracker
            </h2>
            <button
              className="button primary"
              onClick={() => navigate("assignments")}
            >
              Open Assignments
            </button>
          </div>
          {data.assignments.records.length === 0 ? (
            <p>
              {data.assignments.submitted} assignment(s) submitted in your
              workspace. Teacher-approved assignments will also appear here.
            </p>
          ) : (
            data.assignments.records.map((a) => (
              <div className="event" key={a.id}>
                <span>
                  <b>{a.title}</b>
                  <small>
                    {a.course} · {a.totalMarks} marks
                    {a.submittedAt
                      ? ` · Submitted ${new Date(a.submittedAt).toLocaleDateString()}`
                      : ""}
                  </small>
                </span>
                <span className="week-pill">
                  {a.status}
                  {a.score !== null ? ` (${a.score}/${a.totalMarks})` : ""}
                </span>
              </div>
            ))
          )}
        </section>
      )}

      {/* 4. LECTURES COMPLETED TRACKER */}
      {tab === "lectures" && (
        <section className="panel page-stack">
          <div className="panel-heading">
            <div>
              <h2>
                <BookOpen size={18} className="inline" /> Lectures Completed
              </h2>
              <p>
                {data.lectures.completedSegments}/{data.lectures.totalSegments}{" "}
                segments completed · ~{data.lectures.watchMinutes} min watch
                time
              </p>
            </div>
            {data.lectures.continueLesson && (
              <button
                className="button primary"
                onClick={() =>
                  navigate("lessons", data.lectures.continueLesson!.id)
                }
              >
                <Play size={14} /> Continue:{" "}
                {data.lectures.continueLesson.title}
              </button>
            )}
          </div>
          {data.lectures.records
            .filter((r) => courseFilter === "all" || r.course === courseFilter)
            .map((lec) => (
              <article className="panel form-stack" key={lec.id}>
                <div className="panel-heading">
                  <div>
                    <p className="subject">{lec.course.toUpperCase()}</p>
                    <h3>{lec.title}</h3>
                  </div>
                  <span className="week-pill">
                    {lec.status === "Completed" && <Check size={13} />}{" "}
                    {lec.status} ({lec.pct}%)
                  </span>
                </div>
                <div className="bar">
                  <span style={{ width: `${lec.pct}%` }} />
                </div>
              </article>
            ))}
        </section>
      )}
    </div>
  );
}

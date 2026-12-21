import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Bell, Check, Download, Users } from "lucide-react";
import { api } from "../../shared/api";
import { field } from "../../shared/forms";
import type { Props } from "../../app/page-props";

type TeacherTrackerData = {
  config: {
    minAttendancePct: number;
    atRiskQuizPct: number;
  };
  students: Array<{
    studentId: string;
    studentName: string;
    email: string;
    attendancePct: number;
    avgQuizPct: number;
    assignmentsSubmitted: number;
    lecturesPct: number;
    overallProgress: number;
    atRisk: boolean;
  }>;
  leaveRequests: Array<{
    id: string;
    studentName: string;
    course: string;
    sessionDate: string;
    reason: string;
    proofNote: string;
    status: string;
  }>;
};

export function TeacherTrackers({ session, notice }: Props) {
  const [data, setData] = useState<TeacherTrackerData | null>(null);
  const [search, setSearch] = useState("");
  const [attDraft, setAttDraft] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!session || session.role !== "teacher") return;
    try {
      const res = await api<TeacherTrackerData>(
        "/trackers/teacher",
        undefined,
        session.token,
      );
      setData(res);
      setAttDraft(
        Object.fromEntries(res.students.map((s) => [s.studentId, "present"])),
      );
    } catch (e) {
      notice(e instanceof Error ? e.message : "Could not load class trackers.");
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

  const saveAttendance = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!data) return;
    const fd = new FormData(e.currentTarget);
    setBusy(true);
    try {
      await api(
        "/trackers/teacher/attendance",
        {
          course: field(fd, "course"),
          sessionTitle: field(fd, "sessionTitle"),
          sessionDate: field(fd, "sessionDate"),
          entries: data.students.map((s) => ({
            studentId: s.studentId,
            status: attDraft[s.studentId] || "present",
          })),
        },
        session.token,
      );
      notice("Class attendance saved and logged!");
      await load();
    } catch (err) {
      notice(err instanceof Error ? err.message : "Could not save attendance.");
    } finally {
      setBusy(false);
    }
  };

  const reviewLeave = async (id: string, status: "approved" | "rejected") => {
    try {
      await api(`/trackers/teacher/leave/${id}`, { status }, session.token);
      notice(`Leave request ${status}.`);
      await load();
    } catch (err) {
      notice(err instanceof Error ? err.message : "Action failed.");
    }
  };

  const sendReminder = async (studentId: string, studentName: string) => {
    try {
      await api(
        "/trackers/teacher/remind",
        {
          studentId,
          message: `Friendly reminder from ${session.name}: please review upcoming lessons, quizzes, and attendance.`,
        },
        session.token,
      );
      notice(`Reminder sent to ${studentName}.`);
    } catch {
      notice("Could not send reminder.");
    }
  };

  const exportCsv = () => {
    if (!data) return;
    const rows = [
      ["Student", "Attendance %", "Avg Quiz %", "Assignments", "Lectures %", "Overall %", "At Risk"],
      ...data.students.map((s) => [
        s.studentName,
        s.attendancePct,
        s.avgQuizPct,
        s.assignmentsSubmitted,
        s.lecturesPct,
        s.overallProgress,
        s.atRisk ? "Yes" : "No",
      ]),
    ];
    const blob = new Blob([rows.map((r) => r.join(",")).join("\n")], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "class-trackers.csv";
    a.click();
    URL.revokeObjectURL(url);
    notice("Class tracker CSV exported.");
  };

  if (!data) return <div className="panel">Loading class trackers…</div>;

  const filtered = data.students.filter((s) =>
    `${s.studentName} ${s.email}`.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div className="page-stack">
      <section className="panel page-stack">
        <div className="panel-heading">
          <div>
            <h2>
              <Users size={18} className="inline" /> Class Academic Trackers
            </h2>
            <p>
              Attendance, Quizzes, Assignments, and Lectures Completed across
              all students. At-risk students are highlighted automatically.
            </p>
          </div>
          <button className="button outline" onClick={exportCsv}>
            <Download size={15} /> Export CSV
          </button>
        </div>

        <input
          placeholder="Search student by name or email…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        {filtered.map((s) => (
          <article className="panel form-stack" key={s.studentId}>
            <div className="panel-heading">
              <div>
                <h3>
                  {s.studentName}{" "}
                  {s.atRisk && <span className="week-pill">⚠ At Risk</span>}
                </h3>
                <small>{s.email}</small>
              </div>
              <div className="controls">
                <span className="week-pill">Overall: {s.overallProgress}%</span>
                <button
                  type="button"
                  className="button outline"
                  onClick={() => void sendReminder(s.studentId, s.studentName)}
                >
                  <Bell size={13} /> Send Reminder
                </button>
              </div>
            </div>
            <p>
              Attendance: <strong>{s.attendancePct}%</strong> · Quizzes Avg:{" "}
              <strong>{s.avgQuizPct}%</strong> · Assignments:{" "}
              <strong>{s.assignmentsSubmitted}</strong> · Lectures:{" "}
              <strong>{s.lecturesPct}%</strong>
            </p>
          </article>
        ))}
      </section>

      {/* Bulk Attendance Marking */}
      <form
        className="panel form-stack"
        onSubmit={(e) => void saveAttendance(e)}
      >
        <div className="panel-heading">
          <h2>Mark Session Attendance</h2>
          <button
            type="button"
            className="button outline"
            onClick={() =>
              setAttDraft(
                Object.fromEntries(
                  data.students.map((s) => [s.studentId, "present"]),
                ),
              )
            }
          >
            <Check size={14} /> Mark All Present
          </button>
        </div>
        <div className="segment-time-grid">
          <label>
            Course
            <input name="course" defaultValue="Mathematics" required />
          </label>
          <label>
            Session Title
            <input
              name="sessionTitle"
              defaultValue="Live Catch-up Session"
              required
            />
          </label>
          <label>
            Date
            <input
              type="date"
              name="sessionDate"
              defaultValue={new Date().toISOString().slice(0, 10)}
              required
            />
          </label>
        </div>
        {data.students.map((s) => (
          <div className="event" key={s.studentId}>
            <b>{s.studentName}</b>
            <select
              value={attDraft[s.studentId] || "present"}
              onChange={(e) =>
                setAttDraft((prev) => ({
                  ...prev,
                  [s.studentId]: e.target.value,
                }))
              }
            >
              <option value="present">Present</option>
              <option value="absent">Absent</option>
              <option value="late">Late</option>
              <option value="excused">Excused</option>
            </select>
          </div>
        ))}
        <button className="button primary justify-self-start" disabled={busy}>
          Save Attendance Record
        </button>
      </form>

      {/* Absence Leave Requests */}
      {data.leaveRequests.length > 0 && (
        <section className="panel page-stack">
          <h2>Student Absence / Leave Requests</h2>
          {data.leaveRequests.map((req) => (
            <div className="event" key={req.id}>
              <span>
                <b>
                  {req.studentName} · {req.course} ({req.sessionDate})
                </b>
                <small>
                  {req.reason}
                  {req.proofNote ? ` · Proof: ${req.proofNote}` : ""} · Status:{" "}
                  {req.status}
                </small>
              </span>
              {req.status === "pending" && (
                <div className="controls">
                  <button
                    className="button primary"
                    onClick={() => void reviewLeave(req.id, "approved")}
                  >
                    Approve (Excused)
                  </button>
                  <button
                    className="button outline"
                    onClick={() => void reviewLeave(req.id, "rejected")}
                  >
                    Reject
                  </button>
                </div>
              )}
            </div>
          ))}
        </section>
      )}
    </div>
  );
}

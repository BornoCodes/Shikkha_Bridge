import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  Check,
  Download,
  FileSearch,
  Flag,
  Gavel,
  History,
  ShieldCheck,
  Users,
} from "lucide-react";
import { api } from "../../shared/api";
import type { Session } from "../accounts/account.model";

type AdminOverview = {
  needsAttention: {
    pendingTeachers: number;
    pendingNotes: number;
    reportedNotes: number;
    openFlags: number;
    openDisputes: number;
  };
  stats: {
    totalUsers: number;
    students: number;
    teachers: number;
    admins: number;
    activeUsers: number;
    sessionsScheduled: number;
    notesListed: number;
    notesSold: number;
    activeAuctions: number;
    transactionVolumeBdt: number;
    creditsIssued: number;
    creditsSpent: number;
    creditsEscrow: number;
    creditsWithdrawn: number;
    commissionEarned: number;
    totalDecisions: number;
    rejectionRatePct: number;
    avgReviewMinutes: number;
    mostReportedSellers: Array<{ seller: string; strikes: number }>;
  };
};

type BadNoteItem = {
  id: string;
  title: string;
  course: string;
  sellerId: string;
  sellerName: string;
  price: number;
  uploadDate: string;
  preview: string;
  fullContent: string;
  status: string;
  reportCount: number;
  reports: Array<{ buyer: string; reason: string; comment: string; at: string }>;
  avgRating: number | null;
  reviews: Array<{ rating: number; text: string }>;
  autoFlags: string[];
  sellerStrikes: number;
  sellerSuspended: boolean;
};

type NotesQueueData = {
  pending: BadNoteItem[];
  reported: BadNoteItem[];
  lowRated: BadNoteItem[];
  removed: BadNoteItem[];
  decisions: Array<{
    id: string;
    noteTitle: string;
    sellerName: string;
    reviewerName: string;
    decision: string;
    reason: string;
    createdAt: string;
  }>;
};

type TeacherApp = {
  id: string;
  name: string;
  email: string;
  approved: boolean;
  suspended: boolean;
  expertise: string;
  qualifications: string;
  documentName: string;
  appliedAt: string;
  status: string;
  adminNote: string;
};

type FlagItem = {
  id: string;
  contentType: string;
  contentId: string;
  contentTitle: string;
  contentPreview: string;
  ownerName: string;
  reporters: Array<{ userId: string; reason: string; comment: string; at: string }>;
  status: string;
  createdAt: string;
};

type DisputeCase = {
  id: string;
  type: string;
  buyerName: string;
  sellerName: string;
  listingTitle: string;
  amount: number;
  status: string;
  outcome: string | null;
  refundAmount: number;
  decisionNote: string | null;
  timeline: Array<{ actor: string; event: string; at: string }>;
  createdAt: string;
};

type UserRow = {
  id: string;
  name: string;
  email: string;
  role: string;
  approved: boolean;
  suspended: boolean;
  strikes: number;
};

type AuditEntry = {
  id: string;
  adminName: string;
  action: string;
  targetType: string;
  targetId: string;
  reason: string;
  createdAt: string;
};

export type AdminSectionTab =
  | "overview"
  | "notes-review"
  | "teachers"
  | "flags"
  | "disputes"
  | "users"
  | "stats"
  | "audit"
  | "settings";

export function AdminPanelSuite({
  session,
  notice,
  activeTab,
  setActiveTab,
}: {
  session: Session;
  notice: (msg: string) => void;
  activeTab: AdminSectionTab;
  setActiveTab: (t: AdminSectionTab) => void;
}) {
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [notesData, setNotesData] = useState<NotesQueueData | null>(null);
  const [noteTab, setNoteTab] = useState<"pending" | "reported" | "lowRated" | "removed">("pending");
  const [reviewingNote, setReviewingNote] = useState<BadNoteItem | null>(null);
  const [checklist, setChecklist] = useState({
    relevant: true,
    readable: true,
    matchesPreview: true,
    original: true,
    appropriate: true,
  });
  const [teachers, setTeachers] = useState<TeacherApp[]>([]);
  const [flags, setFlags] = useState<FlagItem[]>([]);
  const [disputes, setDisputes] = useState<DisputeCase[]>([]);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [auditLog, setAuditLog] = useState<AuditEntry[]>([]);
  const [busy, setBusy] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [ov, nq, ts, fl, dp, us, al] = await Promise.all([
        api<AdminOverview>("/admin-panel/overview", undefined, session.token),
        api<NotesQueueData>("/admin-panel/notes", undefined, session.token),
        api<TeacherApp[]>("/admin-panel/teachers", undefined, session.token),
        api<FlagItem[]>("/admin-panel/flags", undefined, session.token),
        api<DisputeCase[]>("/admin-panel/disputes", undefined, session.token),
        api<UserRow[]>("/admin-panel/users", undefined, session.token),
        api<AuditEntry[]>("/admin-panel/audit-log", undefined, session.token),
      ]);
      setOverview(ov);
      setNotesData(nq);
      setTeachers(ts);
      setFlags(fl);
      setDisputes(dp);
      setUsers(us);
      setAuditLog(al);
    } catch {
      /* ignore */
    }
  }, [session.token]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const submitNoteDecision = async (
    noteId: string,
    decision: string,
    reason: string,
  ) => {
    if (!reason.trim()) {
      notice("Enter a clear reason for this moderation decision.");
      return;
    }
    setBusy(true);
    try {
      await api(
        `/admin-panel/notes/${noteId}/review`,
        { decision, reason, checklist },
        session.token,
      );
      notice(`Notes decision "${decision}" saved and logged.`);
      setReviewingNote(null);
      await loadAll();
    } catch (e) {
      notice(e instanceof Error ? e.message : "Could not save decision.");
    } finally {
      setBusy(false);
    }
  };

  const teacherDecision = async (
    teacherId: string,
    act: "approve" | "reject" | "request_info" | "suspend",
  ) => {
    const reason =
      act === "approve"
        ? "Verified qualifications and credentials."
        : window.prompt(`Enter reason for "${act}":`) || "";
    if (act !== "approve" && !reason.trim()) return;
    setBusy(true);
    try {
      await api(
        `/admin-panel/teachers/${teacherId}/decision`,
        { action: act, reason },
        session.token,
      );
      notice(`Teacher application updated (${act}).`);
      await loadAll();
    } catch (e) {
      notice(e instanceof Error ? e.message : "Action failed.");
    } finally {
      setBusy(false);
    }
  };

  const flagDecision = async (
    flagId: string,
    act: "dismiss" | "remove" | "warn" | "suspend",
  ) => {
    const reason =
      window.prompt(`Audit reason for "${act}":`, "Reviewed flagged content") || "";
    if (!reason.trim()) return;
    setBusy(true);
    try {
      await api(
        `/admin-panel/flags/${flagId}/decision`,
        { action: act, reason },
        session.token,
      );
      notice(`Flagged content updated (${act}).`);
      await loadAll();
    } catch (e) {
      notice(e instanceof Error ? e.message : "Action failed.");
    } finally {
      setBusy(false);
    }
  };

  const resolveDispute = async (
    e: FormEvent<HTMLFormElement>,
    disputeId: string,
  ) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true);
    try {
      await api(
        `/admin-panel/disputes/${disputeId}/resolve`,
        {
          status: String(fd.get("status") || "resolved"),
          outcome: String(fd.get("outcome") || ""),
          refundAmount: Number(fd.get("refundAmount") || 0),
          decisionNote: String(fd.get("decisionNote") || ""),
        },
        session.token,
      );
      notice("Dispute updated and recorded in audit log.");
      await loadAll();
    } catch (err) {
      notice(err instanceof Error ? err.message : "Could not update dispute.");
    } finally {
      setBusy(false);
    }
  };

  const toggleUserSuspend = async (userId: string) => {
    setBusy(true);
    try {
      await api(
        `/admin-panel/users/${userId}/toggle-suspend`,
        { reason: "Admin moderation status change" },
        session.token,
      );
      notice("User account status updated.");
      await loadAll();
    } catch (err) {
      notice(err instanceof Error ? err.message : "Could not update user.");
    } finally {
      setBusy(false);
    }
  };

  const exportCsv = async () => {
    try {
      const resp = await fetch("/api/admin-panel/export-csv", {
        headers: { Authorization: "Bearer " + session.token },
      });
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "shikkhabridge-platform-stats.csv";
      a.click();
      URL.revokeObjectURL(url);
      notice("Platform stats CSV downloaded.");
    } catch {
      notice("Could not export CSV.");
    }
  };

  const tabButtons: Array<[AdminSectionTab, string]> = [
    ["overview", "Overview"],
    ["notes-review", "Notes Review"],
    ["teachers", "Teachers"],
    ["flags", "Flagged Content"],
    ["disputes", "Disputes"],
    ["users", "Users"],
    ["stats", "Platform Stats"],
    ["audit", "Audit Log"],
    ["settings", "Settings & Feedback"],
  ];

  const activeNotesList = notesData ? notesData[noteTab] : [];

  return (
    <div className="page-stack">
      <div className="controls">
        {tabButtons.map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={"button " + (activeTab === key ? "primary" : "outline")}
            onClick={() => setActiveTab(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {/* OVERVIEW & NEEDS ATTENTION */}
      {activeTab === "overview" && overview && (
        <div className="page-stack">
          <div className="page-grid">
            <article className="panel">
              <p>Total Users</p>
              <h2>{overview.stats.totalUsers}</h2>
              <small>
                {overview.stats.students} students · {overview.stats.teachers}{" "}
                teachers · {overview.stats.admins} admins
              </small>
            </article>
            <article className="panel">
              <p>Notes Listed / Sold</p>
              <h2>
                {overview.stats.notesListed} / {overview.stats.notesSold}
              </h2>
              <small>{overview.stats.activeAuctions} active auctions</small>
            </article>
            <article className="panel">
              <p>Credits & Volume (৳)</p>
              <h2>৳{overview.stats.transactionVolumeBdt}</h2>
              <small>
                Escrow ৳{overview.stats.creditsEscrow} · Commission ৳
                {overview.stats.commissionEarned}
              </small>
            </article>
          </div>

          <section className="panel page-stack">
            <h2>
              <AlertTriangle size={18} className="inline" /> Needs Attention
              Queue
            </h2>
            <div className="page-grid">
              <button
                className="panel text-left"
                onClick={() => setActiveTab("teachers")}
              >
                <p>Pending Teacher Approvals</p>
                <h2>{overview.needsAttention.pendingTeachers}</h2>
              </button>
              <button
                className="panel text-left"
                onClick={() => setActiveTab("notes-review")}
              >
                <p>Bad / Pending Notes Queue</p>
                <h2>
                  {overview.needsAttention.pendingNotes +
                    overview.needsAttention.reportedNotes}
                </h2>
              </button>
              <button
                className="panel text-left"
                onClick={() => setActiveTab("flags")}
              >
                <p>Open Content Flags</p>
                <h2>{overview.needsAttention.openFlags}</h2>
              </button>
              <button
                className="panel text-left"
                onClick={() => setActiveTab("disputes")}
              >
                <p>Open Disputes</p>
                <h2>{overview.needsAttention.openDisputes}</h2>
              </button>
            </div>
          </section>
        </div>
      )}

      {/* BAD NOTES REVIEW WORKFLOW */}
      {activeTab === "notes-review" && notesData && (
        <section className="panel page-stack">
          <div className="panel-heading">
            <div>
              <h2>
                <FileSearch size={18} className="inline" /> Notes Review Queue
                (Bad Notes Moderation)
              </h2>
              <p>
                Inspect full notes files, auto-detection flags, buyer reports,
                and seller strikes before approving or removing listings.
              </p>
            </div>
            {overview && (
              <span className="week-pill">
                Rejection rate: {overview.stats.rejectionRatePct}% · Avg review{" "}
                {overview.stats.avgReviewMinutes}m
              </span>
            )}
          </div>

          <div className="controls">
            {(
              [
                ["pending", `Pending Approval (${notesData.pending.length})`],
                ["reported", `Reported (${notesData.reported.length})`],
                ["lowRated", `Low Rated (${notesData.lowRated.length})`],
                ["removed", `Removed / Rejected (${notesData.removed.length})`],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                className={"button " + (noteTab === k ? "primary" : "outline")}
                onClick={() => {
                  setNoteTab(k);
                  setReviewingNote(null);
                }}
              >
                {label}
              </button>
            ))}
          </div>

          {reviewingNote ? (
            <form
              className="panel form-stack"
              onSubmit={(e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                const submitter = (e.nativeEvent as SubmitEvent)
                  .submitter as HTMLButtonElement | null;
                void submitNoteDecision(
                  reviewingNote.id,
                  submitter?.value || "approve",
                  String(fd.get("reason") || ""),
                );
              }}
            >
              <div className="panel-heading">
                <div>
                  <p className="subject">
                    {reviewingNote.course.toUpperCase()} · Seller:{" "}
                    {reviewingNote.sellerName} ({reviewingNote.sellerStrikes}{" "}
                    strikes
                    {reviewingNote.sellerSuspended ? " · SUSPENDED" : ""})
                  </p>
                  <h3>
                    {reviewingNote.title} — ৳{reviewingNote.price}
                  </h3>
                </div>
                <button
                  type="button"
                  className="button outline"
                  onClick={() => setReviewingNote(null)}
                >
                  Back to Queue
                </button>
              </div>

              {reviewingNote.autoFlags.length > 0 && (
                <div className="controls">
                  {reviewingNote.autoFlags.map((flag, i) => (
                    <span className="week-pill" key={i}>
                      ⚠ {flag}
                    </span>
                  ))}
                </div>
              )}

              <div className="panel">
                <h3>Full Notes File Viewer (Admin Full Access)</h3>
                <p className="whitespace-pre-line mt-1">
                  {reviewingNote.fullContent}
                </p>
              </div>

              {reviewingNote.reports.length > 0 && (
                <div className="panel">
                  <h3>Buyer Reports ({reviewingNote.reports.length})</h3>
                  <ul className="content-list">
                    {reviewingNote.reports.map((r, i) => (
                      <li key={i}>
                        <strong>{r.buyer}</strong> [{r.reason}]: {r.comment}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {reviewingNote.reviews.length > 0 && (
                <div className="panel">
                  <h3>
                    Student Notes Reviews ({reviewingNote.reviews.length})
                    {reviewingNote.avgRating !== null
                      ? ` · Avg ★ ${reviewingNote.avgRating}/5`
                      : ""}
                  </h3>
                  <ul className="content-list">
                    {reviewingNote.reviews.map((rv, i) => (
                      <li key={i}>
                        <strong>★ {rv.rating}/5</strong> — {rv.text}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <fieldset className="quiz-question form-stack">
                <legend>Admin Quality & Safety Review Checklist</legend>
                {(
                  [
                    ["relevant", "Relevant to the stated course and topic"],
                    ["readable", "Readable, clear, and complete"],
                    ["matchesPreview", "Matches listing description and preview"],
                    ["original", "Not copied from a textbook or another seller"],
                    ["appropriate", "Free of offensive or harmful content"],
                  ] as const
                ).map(([key, label]) => (
                  <label className="controls" key={key}>
                    <input
                      type="checkbox"
                      checked={checklist[key]}
                      onChange={(e) =>
                        setChecklist((prev) => ({
                          ...prev,
                          [key]: e.target.checked,
                        }))
                      }
                    />
                    {label}
                  </label>
                ))}
              </fieldset>

              <label>
                Decision Reason (required · logged to immutable Audit Log)
                <textarea
                  name="reason"
                  rows={2}
                  required
                  placeholder="Explain approval, rejection feedback, removal, strike, or refund reason…"
                />
              </label>

              <div className="controls">
                <button className="button primary" value="approve" disabled={busy}>
                  <Check size={14} /> Approve
                </button>
                <button className="button outline" value="reject" disabled={busy}>
                  Reject (Return with Feedback)
                </button>
                <button className="button outline" value="remove" disabled={busy}>
                  Remove & Cancel Auction
                </button>
                <button className="button outline" value="warn" disabled={busy}>
                  Warn Seller (+1 Strike)
                </button>
                <button className="button outline" value="suspend" disabled={busy}>
                  Suspend Seller
                </button>
                <button className="button coral" value="refund" disabled={busy}>
                  Confirm Bad & Refund Buyers
                </button>
                <button className="button outline" value="dismiss" disabled={busy}>
                  Dismiss Reports
                </button>
              </div>
            </form>
          ) : (
            <div className="page-stack">
              {activeNotesList.length === 0 && (
                <p>No notes in this tab.</p>
              )}
              {activeNotesList.map((note) => (
                <article className="panel form-stack" key={note.id}>
                  <div className="panel-heading">
                    <div>
                      <p className="subject">
                        {note.course} · Seller: {note.sellerName} (
                        {note.sellerStrikes} strikes) · ৳{note.price} ·{" "}
                        {new Date(note.uploadDate).toLocaleDateString()}
                      </p>
                      <h3>{note.title}</h3>
                    </div>
                    <div className="controls">
                      {note.avgRating !== null && (
                        <span className="week-pill">★ {note.avgRating}</span>
                      )}
                      {note.reportCount > 0 && (
                        <span className="week-pill">
                          {note.reportCount} reports
                        </span>
                      )}
                      <button
                        type="button"
                        className="button primary"
                        onClick={() => setReviewingNote(note)}
                      >
                        Open Full Review
                      </button>
                    </div>
                  </div>
                  <p>{note.preview}</p>
                  {note.autoFlags.length > 0 && (
                    <small>Auto-detected: {note.autoFlags.join(" · ")}</small>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TEACHERS APPROVAL & MANAGEMENT */}
      {activeTab === "teachers" && (
        <section className="panel page-stack">
          <h2>
            <ShieldCheck size={18} className="inline" /> Teacher Applications &
            Approvals
          </h2>
          {teachers.map((t) => (
            <article className="panel form-stack" key={t.id}>
              <div className="panel-heading">
                <div>
                  <p className="subject">
                    {t.email} · Expertise: {t.expertise} · Applied{" "}
                    {new Date(t.appliedAt).toLocaleDateString()}
                  </p>
                  <h3>{t.name}</h3>
                </div>
                <span className="week-pill">{t.status}</span>
              </div>
              <p>
                Qualifications: {t.qualifications} · Document:{" "}
                <strong>{t.documentName}</strong>
              </p>
              {t.adminNote && <small>Last note: {t.adminNote}</small>}
              <div className="controls">
                {!t.approved && (
                  <button
                    className="button primary"
                    disabled={busy}
                    onClick={() => void teacherDecision(t.id, "approve")}
                  >
                    Approve
                  </button>
                )}
                <button
                  className="button outline"
                  disabled={busy}
                  onClick={() => void teacherDecision(t.id, "request_info")}
                >
                  Request More Info
                </button>
                <button
                  className="button outline"
                  disabled={busy}
                  onClick={() => void teacherDecision(t.id, "reject")}
                >
                  Reject
                </button>
                {t.approved && (
                  <button
                    className="button outline"
                    disabled={busy}
                    onClick={() => void teacherDecision(t.id, "suspend")}
                  >
                    Suspend / Revoke
                  </button>
                )}
              </div>
            </article>
          ))}
        </section>
      )}

      {/* FLAGGED CONTENT QUEUE */}
      {activeTab === "flags" && (
        <section className="panel page-stack">
          <h2>
            <Flag size={18} className="inline" /> Flagged Content Queue
          </h2>
          <p>
            Content with 5+ unique reports is auto-hidden pending review.
            Removed items are soft-deleted for audit and appeals.
          </p>
          {flags.length === 0 && <p>No flagged content.</p>}
          {flags.map((f) => (
            <article className="panel form-stack" key={f.id}>
              <div className="panel-heading">
                <div>
                  <p className="subject">
                    {f.contentType.toUpperCase()} · Owner: {f.ownerName} ·{" "}
                    {f.reporters.length} report(s)
                  </p>
                  <h3>{f.contentTitle}</h3>
                </div>
                <span className="week-pill">{f.status}</span>
              </div>
              <p>{f.contentPreview}</p>
              <div className="controls">
                <button
                  className="button outline"
                  disabled={busy}
                  onClick={() => void flagDecision(f.id, "dismiss")}
                >
                  Dismiss Flag
                </button>
                <button
                  className="button primary"
                  disabled={busy}
                  onClick={() => void flagDecision(f.id, "remove")}
                >
                  Remove Content (Soft Delete)
                </button>
                <button
                  className="button outline"
                  disabled={busy}
                  onClick={() => void flagDecision(f.id, "warn")}
                >
                  Warn Owner
                </button>
                <button
                  className="button outline"
                  disabled={busy}
                  onClick={() => void flagDecision(f.id, "suspend")}
                >
                  Suspend Owner
                </button>
              </div>
            </article>
          ))}
        </section>
      )}

      {/* DISPUTES MANAGEMENT */}
      {activeTab === "disputes" && (
        <section className="panel page-stack">
          <h2>
            <Gavel size={18} className="inline" /> Dispute Management
          </h2>
          {disputes.length === 0 && <p>No disputes.</p>}
          {disputes.map((d) => (
            <article className="panel form-stack" key={d.id}>
              <div className="panel-heading">
                <div>
                  <p className="subject">
                    {d.type.toUpperCase()} · Buyer: {d.buyerName} vs Seller:{" "}
                    {d.sellerName} · ৳{d.amount}
                  </p>
                  <h3>{d.listingTitle}</h3>
                </div>
                <span className="week-pill">
                  {d.status}
                  {d.outcome ? ` · ${d.outcome}` : ""}
                </span>
              </div>
              <ul className="content-list">
                {d.timeline.map((ev, i) => (
                  <li key={i}>
                    <strong>{ev.actor}:</strong> {ev.event}{" "}
                    <small>({new Date(ev.at).toLocaleString()})</small>
                  </li>
                ))}
              </ul>
              {d.status !== "closed" && (
                <form
                  className="form-stack"
                  onSubmit={(e) => void resolveDispute(e, d.id)}
                >
                  <div className="segment-time-grid">
                    <label>
                      Dispute Status
                      <select name="status" defaultValue="resolved">
                        <option value="under_review">Under Review</option>
                        <option value="awaiting_response">
                          Awaiting Response
                        </option>
                        <option value="resolved">Resolved</option>
                        <option value="closed">Closed</option>
                      </select>
                    </label>
                    <label>
                      Resolution Outcome
                      <select name="outcome" defaultValue="partial_refund">
                        <option value="full_refund">Full Refund to Buyer</option>
                        <option value="partial_refund">Partial Refund</option>
                        <option value="release_seller">
                          Release Funds to Seller
                        </option>
                        <option value="reject">Reject Dispute</option>
                      </select>
                    </label>
                    <label>
                      Partial Refund Amount (৳)
                      <input
                        type="number"
                        name="refundAmount"
                        min={0}
                        max={d.amount}
                        defaultValue={Math.round(d.amount / 2)}
                      />
                    </label>
                  </div>
                  <label>
                    Written Decision
                    <input
                      name="decisionNote"
                      required
                      placeholder="Explain the decision for both parties…"
                    />
                  </label>
                  <button
                    className="button primary justify-self-start"
                    disabled={busy}
                  >
                    Save Dispute Decision
                  </button>
                </form>
              )}
            </article>
          ))}
        </section>
      )}

      {/* USERS MANAGEMENT */}
      {activeTab === "users" && (
        <section className="panel page-stack">
          <h2>
            <Users size={18} className="inline" /> Platform Users ({users.length})
          </h2>
          {users.map((u) => (
            <div className="event" key={u.id}>
              <span>
                <b>
                  {u.name} ({u.role})
                </b>
                <small>
                  {u.email} · {u.approved ? "Approved" : "Pending"} ·{" "}
                  {u.strikes} strikes
                  {u.suspended ? " · SUSPENDED" : ""}
                </small>
              </span>
              {u.role !== "admin" && (
                <button
                  className="button outline"
                  disabled={busy}
                  onClick={() => void toggleUserSuspend(u.id)}
                >
                  {u.suspended ? "Restore" : "Suspend"}
                </button>
              )}
            </div>
          ))}
        </section>
      )}

      {/* PLATFORM STATS & CSV EXPORT */}
      {activeTab === "stats" && overview && (
        <section className="panel page-stack">
          <div className="panel-heading">
            <h2>Platform Statistics & Credits in Circulation</h2>
            <button className="button primary" onClick={() => void exportCsv()}>
              <Download size={15} /> Export CSV Report
            </button>
          </div>
          <div className="page-grid">
            {(
              [
                ["Total Users", overview.stats.totalUsers],
                ["Students", overview.stats.students],
                ["Teachers", overview.stats.teachers],
                ["Sessions Held", overview.stats.sessionsScheduled],
                ["Notes Listed", overview.stats.notesListed],
                ["Notes Sold", overview.stats.notesSold],
                ["Credits Issued (৳)", `৳${overview.stats.creditsIssued}`],
                ["Credits Spent (৳)", `৳${overview.stats.creditsSpent}`],
                ["Held in Escrow (৳)", `৳${overview.stats.creditsEscrow}`],
                ["Withdrawn (৳)", `৳${overview.stats.creditsWithdrawn}`],
                ["Platform Commission", `৳${overview.stats.commissionEarned}`],
                ["Notes Decisions", overview.stats.totalDecisions],
              ] as const
            ).map(([label, val]) => (
              <article className="panel" key={label}>
                <p>{label}</p>
                <h3>{val}</h3>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* IMMUTABLE AUDIT LOG */}
      {activeTab === "audit" && (
        <section className="panel page-stack">
          <h2>
            <History size={18} className="inline" /> Immutable Admin Audit Log
          </h2>
          <p>
            Every approval, removal, strike, and refund is recorded permanently.
          </p>
          <ul className="content-list">
            {auditLog.map((entry) => (
              <li key={entry.id}>
                <strong>{entry.action}</strong> by {entry.adminName} on{" "}
                {entry.targetType}:{entry.targetId.slice(0, 12)} —{" "}
                {entry.reason}{" "}
                <small>({new Date(entry.createdAt).toLocaleString()})</small>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

import { useCallback, useEffect, useState } from "react";
import { Flag, MessageSquareReply, Sparkles, Star } from "lucide-react";
import { api } from "../../shared/api";
import type { Props } from "../../app/page-props";
import { CATEGORY_LABELS, type TeacherFeedbackData } from "./feedback.model";

export function TeacherFeedback({ session, notice }: Props) {
  const [data, setData] = useState<TeacherFeedbackData | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    if (!session) return;
    try {
      const res = await api<TeacherFeedbackData>(
        "/feedback/teacher",
        undefined,
        session.token,
      );
      setData(res);
    } catch (e) {
      notice(e instanceof Error ? e.message : "Could not load your feedback.");
    }
  }, [session, notice]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!session || (session.role !== "teacher" && session.role !== "admin")) {
    return <div className="panel">A teacher account is required.</div>;
  }

  const sendReply = async (reviewId: string) => {
    const text = (replyDrafts[reviewId] || "").trim();
    if (!text) return;
    try {
      await api(`/feedback/${reviewId}/reply`, { reply: text }, session.token);
      setReplyDrafts((prev) => ({ ...prev, [reviewId]: "" }));
      notice("Public reply posted.");
      await load();
    } catch (e) {
      notice(e instanceof Error ? e.message : "Could not post reply.");
    }
  };

  const reportReview = async (reviewId: string) => {
    try {
      await api(
        `/feedback/${reviewId}/report`,
        { reason: "Reported by tutor as abusive or fake" },
        session.token,
      );
      notice("Review reported to Admin Moderation.");
    } catch (e) {
      notice(e instanceof Error ? e.message : "Could not report review.");
    }
  };

  return (
    <div className="page-stack">
      <section className="panel page-stack">
        <div className="panel-heading">
          <h2>
            <Star size={18} className="inline" /> My Tutor Feedback
          </h2>
          <span className="week-pill">
            Read-only reviews · Reply politely or report abuse
          </span>
        </div>

        <div className="page-grid">
          <div className="panel">
            <p>Overall Average Rating</p>
            <h3>★ {data?.averageRating || "—"} / 5</h3>
          </div>
          <div className="panel">
            <p>Total Published Reviews</p>
            <h3>{data?.reviewCount ?? 0}</h3>
          </div>
        </div>

        <div className="page-stack">
          <h3>Category Scores</h3>
          {CATEGORY_LABELS.map(([key, label]) => {
            const val = data?.categoryAverages?.[key] ?? 0;
            return (
              <div key={key}>
                <div className="panel-heading">
                  <span>{label}</span>
                  <strong>{val} / 5</strong>
                </div>
                <div
                  style={{
                    height: 8,
                    borderRadius: 999,
                    background: "var(--surface-2, #e5e7eb)",
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      width: `${Math.round((val / 5) * 100)}%`,
                      height: "100%",
                      background: "var(--accent, #2563eb)",
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <div className="page-grid">
        <section className="panel page-stack">
          <h3>
            <Sparkles size={16} className="inline" /> Improvement Insights
          </h3>
          {data?.insights.map((ins, i) => (
            <p key={i}>• {ins}</p>
          ))}
          {!data?.insights.length && (
            <p>Insights will appear once students submit reviews.</p>
          )}
        </section>

        <section className="panel page-stack">
          <h3>Top Tags</h3>
          <div className="controls">
            {data?.tagSummary.map((t) => (
              <span className="week-pill" key={t.tag}>
                {t.tag} ({t.count})
              </span>
            ))}
            {!data?.tagSummary.length && <p>No tags yet.</p>}
          </div>
        </section>
      </div>

      <section className="panel page-stack">
        <h3>Student Reviews by Lecture</h3>
        {data?.reviews.map((rev) => (
          <article className="panel form-stack" key={rev.id}>
            <div className="panel-heading">
              <strong>
                {rev.lessonTitle} · {rev.authorLabel}
              </strong>
              <span className="week-pill">
                ★ {rev.overallRating}/5 ·{" "}
                {new Date(rev.createdAt).toLocaleDateString()}
              </span>
            </div>
            {rev.comment && <p>{rev.comment}</p>}
            {rev.whatWentWrong && (
              <p>
                <strong>Actionable note:</strong> {rev.whatWentWrong}
              </p>
            )}
            {rev.tutorReply ? (
              <p>
                <strong>Your Public Reply:</strong> {rev.tutorReply}
              </p>
            ) : (
              <div className="controls">
                <input
                  value={replyDrafts[rev.id] || ""}
                  onChange={(e) =>
                    setReplyDrafts((prev) => ({
                      ...prev,
                      [rev.id]: e.target.value,
                    }))
                  }
                  placeholder="Write a short, polite public reply…"
                />
                <button
                  type="button"
                  className="button primary"
                  onClick={() => void sendReply(rev.id)}
                >
                  <MessageSquareReply size={14} className="inline" /> Post Reply
                </button>
              </div>
            )}
            <div className="controls">
              <button
                type="button"
                className="button outline"
                onClick={() => void reportReview(rev.id)}
              >
                <Flag size={13} className="inline" /> Report Abusive / Fake
              </button>
            </div>
          </article>
        ))}
        {!data?.reviews.length && <p>No published reviews yet.</p>}
      </section>
    </div>
  );
}


import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Flag, Star, ThumbsUp } from "lucide-react";
import { api } from "../../shared/api";
import type { Props } from "../../app/page-props";
import {
  CATEGORY_LABELS,
  type FeedbackCategories,
  type PublicReviewItem,
  type StudentFeedbackData,
} from "./feedback.model";

const DEFAULT_CATS: FeedbackCategories = {
  clarity: 5,
  subjectKnowledge: 5,
  pace: 4,
  engagement: 5,
  punctuality: 5,
  materials: 5,
};

export function Feedback({ session, notice }: Props) {
  const [data, setData] = useState<StudentFeedbackData | null>(null);
  const [skippedIds, setSkippedIds] = useState<string[]>([]);
  const [lessonId, setLessonId] = useState("");
  const [overallRating, setOverallRating] = useState(5);
  const [categories, setCategories] = useState<FeedbackCategories>(DEFAULT_CATS);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [comment, setComment] = useState("");
  const [whatWentWrong, setWhatWentWrong] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!session || session.role !== "student") return;
    try {
      const res = await api<StudentFeedbackData>(
        "/feedback/student",
        undefined,
        session.token,
      );
      setData(res);
      if (!lessonId && res.pendingReminders.length) {
        setLessonId(res.pendingReminders[0].lessonId);
      }
    } catch (e) {
      notice(e instanceof Error ? e.message : "Could not load tutor feedback.");
    }
  }, [session, notice, lessonId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!session || session.role !== "student") {
    return <div className="panel">A student account is required.</div>;
  }

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  };

  const resetForm = () => {
    setEditingId(null);
    setOverallRating(5);
    setCategories(DEFAULT_CATS);
    setSelectedTags([]);
    setComment("");
    setWhatWentWrong("");
    setAnonymous(false);
  };

  const startEdit = (rev: PublicReviewItem) => {
    setEditingId(rev.id);
    setLessonId(rev.lessonId);
    setOverallRating(rev.overallRating);
    setCategories(rev.categories);
    setSelectedTags(rev.tags);
    setComment(rev.comment);
    setWhatWentWrong(rev.whatWentWrong || "");
    setAnonymous(rev.anonymous);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      if (editingId) {
        await api(
          `/feedback/${editingId}`,
          {
            overallRating,
            categories,
            tags: selectedTags,
            comment,
            whatWentWrong: overallRating <= 2 ? whatWentWrong : undefined,
            anonymous,
          },
          session.token,
          "PUT",
        );
        notice("Feedback updated!");
      } else {
        const res = await api<{ starsAwarded: number; heldForModeration: boolean }>(
          "/feedback",
          {
            lessonId,
            overallRating,
            categories,
            tags: selectedTags,
            comment,
            whatWentWrong: overallRating <= 2 ? whatWentWrong : undefined,
            anonymous,
          },
          session.token,
        );
        notice(
          res.heldForModeration
            ? "Thank you! Your review is being checked by moderators."
            : `Thank you for your feedback! ${res.starsAwarded ? `+${res.starsAwarded} ★ earned!` : ""}`,
        );
      }
      resetForm();
      await load();
    } catch (err) {
      notice(err instanceof Error ? err.message : "Could not submit feedback.");
    }
  };

  const markHelpful = async (id: string) => {
    await api(`/feedback/${id}/helpful`, {}, session.token);
    await load();
  };

  const reportReview = async (id: string) => {
    await api(
      `/feedback/${id}/report`,
      { reason: "Flagged by student for review" },
      session.token,
    );
    notice("Review reported to Admin Moderation.");
  };

  const reminders = (data?.pendingReminders || []).filter(
    (r) => !skippedIds.includes(r.lessonId),
  );

  return (
    <div className="page-stack">
      {reminders.length > 0 && (
        <section className="panel page-stack">
          <h3>Rate Your Completed Lectures</h3>
          {reminders.map((rem) => (
            <div className="event" key={rem.lessonId}>
              <span>
                <strong>{rem.lessonTitle}</strong> · Tutor: {rem.tutorName}
              </span>
              <div className="controls">
                <button
                  type="button"
                  className="button primary"
                  onClick={() => {
                    setEditingId(null);
                    setLessonId(rem.lessonId);
                  }}
                >
                  Rate Now
                </button>
                <button
                  type="button"
                  className="button outline"
                  onClick={() => setSkippedIds((s) => [...s, rem.lessonId])}
                >
                  Skip
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      <section className="panel page-stack">
        <h2>
          <Star size={18} className="inline" />{" "}
          {editingId ? "Edit Your Tutor Feedback" : "Rate Your Tutor"}
        </h2>
        <p>
          Feedback is verified against lectures you attended or completed. Edit
          window: {data?.settings.editWindowHours ?? 48} hours.
        </p>

        <form className="form-stack" onSubmit={(e) => void handleSubmit(e)}>
          {!editingId && (
            <label>
              Completed Lecture
              <select
                value={lessonId}
                onChange={(e) => setLessonId(e.target.value)}
                required
              >
                <option value="" disabled>
                  Select a completed lecture
                </option>
                {(data?.eligibleLectures || [])
                  .filter((l) => !l.alreadyReviewed)
                  .map((l) => (
                    <option key={l.lessonId} value={l.lessonId}>
                      {l.lessonTitle} — {l.tutorName}
                    </option>
                  ))}
              </select>
            </label>
          )}

          <label>
            Overall Star Rating (1–5)
            <select
              value={overallRating}
              onChange={(e) => setOverallRating(Number(e.target.value))}
            >
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  {"★".repeat(n)} ({n} / 5)
                </option>
              ))}
            </select>
          </label>

          <div className="segment-time-grid">
            {CATEGORY_LABELS.map(([key, label]) => (
              <label key={key}>
                {label} (1–5)
                <select
                  value={categories[key]}
                  onChange={(e) =>
                    setCategories((prev) => ({
                      ...prev,
                      [key]: Number(e.target.value),
                    }))
                  }
                >
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>
                      {n} ★
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>

          <div>
            <p>Quick Tags</p>
            <div className="controls">
              {(data?.availableTags || []).map((tag) => (
                <button
                  key={tag}
                  type="button"
                  className={
                    selectedTags.includes(tag)
                      ? "button primary"
                      : "button outline"
                  }
                  onClick={() => toggleTag(tag)}
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>

          {overallRating <= 2 && (
            <label>
              What went wrong? (Required for 2★ or below)
              <textarea
                value={whatWentWrong}
                onChange={(e) => setWhatWentWrong(e.target.value)}
                required
                maxLength={600}
                placeholder="Share specific, actionable details so the tutor can improve."
              />
            </label>
          )}

          <label>
            Written Comment (optional, max 1000 chars)
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              maxLength={1000}
              placeholder="How did the session help you?"
            />
          </label>

          <label className="controls">
            <input
              type="checkbox"
              checked={anonymous}
              onChange={(e) => setAnonymous(e.target.checked)}
            />
            Submit anonymously (hides your name from the tutor and other
            students)
          </label>

          <div className="controls">
            <button className="button primary" disabled={!editingId && !lessonId}>
              {editingId ? "Save Changes" : "Submit Feedback (+3 ★)"}
            </button>
            {editingId && (
              <button
                type="button"
                className="button outline"
                onClick={resetForm}
              >
                Cancel Edit
              </button>
            )}
          </div>
        </form>
      </section>

      <section className="panel page-stack">
        <h3>My Submitted Feedback</h3>
        {data?.myReviews.map((rev) => (
          <article className="panel form-stack" key={rev.id}>
            <div className="panel-heading">
              <strong>
                {rev.lessonTitle} · {rev.tutorName}
              </strong>
              <span className="week-pill">
                ★ {rev.overallRating}/5 · {rev.status}
              </span>
            </div>
            {rev.tags.length > 0 && (
              <div className="controls">
                {rev.tags.map((t) => (
                  <span className="week-pill" key={t}>
                    {t}
                  </span>
                ))}
              </div>
            )}
            {rev.comment && <p>{rev.comment}</p>}
            {rev.tutorReply && (
              <p>
                <strong>Tutor Reply:</strong> {rev.tutorReply}
              </p>
            )}
            <div className="controls">
              {rev.canEdit && (
                <button
                  type="button"
                  className="button outline"
                  onClick={() => startEdit(rev)}
                >
                  Edit (within 48h)
                </button>
              )}
              <button
                type="button"
                className="button outline"
                onClick={() => void markHelpful(rev.id)}
              >
                <ThumbsUp size={13} className="inline" /> Helpful (
                {rev.helpfulCount})
              </button>
              <button
                type="button"
                className="button outline"
                onClick={() => void reportReview(rev.id)}
              >
                <Flag size={13} className="inline" /> Report
              </button>
            </div>
          </article>
        ))}
        {!data?.myReviews.length && <p>You have not submitted any feedback yet.</p>}
      </section>
    </div>
  );
}

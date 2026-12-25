import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useModerationController } from "./useModerationController";
import { TranscriptApiSettings } from "./TranscriptApiSettings";
import { AdminPanelSuite, type AdminSectionTab } from "./AdminPanelSuite";
import { api } from "../../shared/api";
import type { Props } from "../../app/page-props";
import type { MotivationRulesConfig } from "../motivation/motivation.model";

type AdminFeedbackData = {
  settings: {
    feedbackWindowDays: number;
    editWindowHours: number;
    minPublicReviews: number;
    lowRatingAlertThreshold: number;
    lowRatingAlertMinReviews: number;
    bannedWords: string[];
  };
  stats: {
    totalReviews: number;
    publishedReviews: number;
    flaggedReviews: number;
    averageTutorRating: number;
    tutorResponseRate: number;
  };
  flaggedTutors: Array<{ tutorName: string; averageRating: number; reviewCount: number }>;
  queue: Array<{
    id: string;
    studentName: string;
    tutorName: string;
    lessonTitle: string;
    overallRating: number;
    comment: string;
    flaggedReason: string | null;
    status: string;
    reportCount: number;
  }>;
};

export function Admin({ session, notice }: Props) {
  const { info, reviewPayout } = useModerationController({
    session,
    notice,
  });
  const [activeTab, setActiveTab] = useState<AdminSectionTab>("overview");
  const [fbAdmin, setFbAdmin] = useState<AdminFeedbackData | null>(null);
  const [starConfig, setStarConfig] = useState<MotivationRulesConfig | null>(null);

  const loadSettings = useCallback(async () => {
    if (!session || session.role !== "admin") return;
    try {
      const [fb, stars] = await Promise.all([
        api<AdminFeedbackData>("/feedback/admin", undefined, session.token),
        api<MotivationRulesConfig>(
          "/motivation/admin/config",
          undefined,
          session.token,
        ),
      ]);
      setFbAdmin(fb);
      setStarConfig(stars);
    } catch {
      /* ignore */
    }
  }, [session]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  if (session?.role !== "admin")
    return <div className="panel">An administrator account is required.</div>;

  const moderateReview = async (
    id: string,
    act: "approve" | "hide" | "remove" | "warn",
  ) => {
    try {
      await api(
        `/feedback/admin/${id}/moderate`,
        {
          action: act,
          ...(act === "warn"
            ? { reason: "Abusive or inappropriate review language." }
            : {}),
        },
        session.token,
      );
      notice(`Review action "${act}" applied.`);
      await loadSettings();
    } catch (e) {
      notice(e instanceof Error ? e.message : "Moderation action failed.");
    }
  };

  const saveFeedbackSettings = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    try {
      await api(
        "/feedback/admin/config",
        {
          feedbackWindowDays: Number(fd.get("feedbackWindowDays")),
          editWindowHours: Number(fd.get("editWindowHours")),
          minPublicReviews: Number(fd.get("minPublicReviews")),
          lowRatingAlertThreshold: Number(fd.get("lowRatingAlertThreshold")),
          bannedWords: String(fd.get("bannedWords") || "")
            .split(",")
            .map((w) => w.trim())
            .filter(Boolean),
        },
        session.token,
        "PUT",
      );
      notice("Feedback moderation settings saved.");
      await loadSettings();
    } catch (err) {
      notice(err instanceof Error ? err.message : "Could not save settings.");
    }
  };

  const saveStarSettings = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    try {
      await api(
        "/motivation/admin/config",
        {
          lectureSegment: Number(fd.get("lectureSegment")),
          assignment: Number(fd.get("assignment")),
          attendance: Number(fd.get("attendance")),
          mistakeMastered: Number(fd.get("mistakeMastered")),
          feedback: Number(fd.get("feedback")),
          dailyRepeatableCap: Number(fd.get("dailyRepeatableCap")),
          teacherDailyBonusCap: Number(fd.get("teacherDailyBonusCap")),
          leaderboardEnabled: fd.has("leaderboardEnabled"),
        },
        session.token,
        "PUT",
      );
      notice("Stars & motivation rules updated.");
      await loadSettings();
    } catch (err) {
      notice(err instanceof Error ? err.message : "Could not save star rules.");
    }
  };

  return (
    <div className="page-stack">
      <AdminPanelSuite
        session={session}
        notice={notice}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
      />

      {activeTab === "settings" && (
        <>
          <TranscriptApiSettings key={session.token} token={session.token} />

          <section className="panel">
            <h2>Seller Payouts</h2>
            {info?.payouts.map((item) => (
              <div className="event" key={item.id}>
                <span>
                  {item.seller} · {item.destination} · ৳{item.amount} ·{" "}
                  {item.status}
                </span>
                {item.status !== "paid" && (
                  <button
                    className="button primary"
                    onClick={() => reviewPayout(item)}
                  >
                    {item.status === "requested"
                      ? "Approve payout"
                      : "Reconcile payout"}
                  </button>
                )}
              </div>
            ))}
            {(!info?.payouts || info.payouts.length === 0) && (
              <p>No payout requests.</p>
            )}
          </section>

          {fbAdmin && (
            <section className="panel page-stack">
              <h2>Tutor Feedback Review & Settings</h2>
              <div className="page-grid">
                <div className="panel">
                  <p>Platform Avg Tutor Rating</p>
                  <h3>★ {fbAdmin.stats.averageTutorRating || "—"}</h3>
                </div>
                <div className="panel">
                  <p>Tutor Response Rate</p>
                  <h3>{fbAdmin.stats.tutorResponseRate}%</h3>
                </div>
                <div className="panel">
                  <p>Flagged / Pending Reviews</p>
                  <h3>{fbAdmin.stats.flaggedReviews}</h3>
                </div>
              </div>

              {fbAdmin.queue.length === 0 ? (
                <p>No flagged reviews awaiting moderation.</p>
              ) : (
                fbAdmin.queue.map((rev) => (
                  <article className="panel form-stack" key={rev.id}>
                    <p>
                      <strong>{rev.studentName}</strong> reviewed{" "}
                      <strong>{rev.tutorName}</strong> ({rev.lessonTitle}) · ★{" "}
                      {rev.overallRating}/5 · {rev.status}
                    </p>
                    {rev.flaggedReason && <small>{rev.flaggedReason}</small>}
                    <p>{rev.comment}</p>
                    <div className="controls">
                      <button
                        className="button primary"
                        onClick={() => void moderateReview(rev.id, "approve")}
                      >
                        Approve
                      </button>
                      <button
                        className="button outline"
                        onClick={() => void moderateReview(rev.id, "hide")}
                      >
                        Hide
                      </button>
                      <button
                        className="button outline"
                        onClick={() => void moderateReview(rev.id, "remove")}
                      >
                        Remove
                      </button>
                      <button
                        className="button outline"
                        onClick={() => void moderateReview(rev.id, "warn")}
                      >
                        Warn Student
                      </button>
                    </div>
                  </article>
                ))
              )}

              <form
                className="form-stack"
                onSubmit={(e) => void saveFeedbackSettings(e)}
              >
                <div className="segment-time-grid">
                  <label>
                    Feedback Window (days)
                    <input
                      type="number"
                      name="feedbackWindowDays"
                      defaultValue={fbAdmin.settings.feedbackWindowDays}
                    />
                  </label>
                  <label>
                    Edit Window (hours)
                    <input
                      type="number"
                      name="editWindowHours"
                      defaultValue={fbAdmin.settings.editWindowHours}
                    />
                  </label>
                  <label>
                    Min Public Reviews
                    <input
                      type="number"
                      name="minPublicReviews"
                      defaultValue={fbAdmin.settings.minPublicReviews}
                    />
                  </label>
                  <label>
                    Low-Rating Alert Threshold
                    <input
                      type="number"
                      step="0.1"
                      name="lowRatingAlertThreshold"
                      defaultValue={fbAdmin.settings.lowRatingAlertThreshold}
                    />
                  </label>
                </div>
                <label>
                  Auto-Flag Word Filter (comma-separated)
                  <input
                    name="bannedWords"
                    defaultValue={fbAdmin.settings.bannedWords.join(", ")}
                  />
                </label>
                <button className="button primary justify-self-start">
                  Save Feedback Settings
                </button>
              </form>
            </section>
          )}

          {starConfig && (
            <section className="panel page-stack">
              <h2>Stars & Motivation Rules</h2>
              <form
                className="form-stack"
                onSubmit={(e) => void saveStarSettings(e)}
              >
                <div className="segment-time-grid">
                  <label>
                    Lecture Segment (★)
                    <input
                      type="number"
                      name="lectureSegment"
                      defaultValue={starConfig.lectureSegment}
                    />
                  </label>
                  <label>
                    Assignment Submitted (★)
                    <input
                      type="number"
                      name="assignment"
                      defaultValue={starConfig.assignment}
                    />
                  </label>
                  <label>
                    Attendance (★)
                    <input
                      type="number"
                      name="attendance"
                      defaultValue={starConfig.attendance}
                    />
                  </label>
                  <label>
                    Mistake Mastered (★)
                    <input
                      type="number"
                      name="mistakeMastered"
                      defaultValue={starConfig.mistakeMastered}
                    />
                  </label>
                  <label>
                    Tutor Feedback (★)
                    <input
                      type="number"
                      name="feedback"
                      defaultValue={starConfig.feedback}
                    />
                  </label>
                  <label>
                    Daily Repeatable Cap (★)
                    <input
                      type="number"
                      name="dailyRepeatableCap"
                      defaultValue={starConfig.dailyRepeatableCap}
                    />
                  </label>
                  <label>
                    Teacher Daily Bonus Cap (★)
                    <input
                      type="number"
                      name="teacherDailyBonusCap"
                      defaultValue={starConfig.teacherDailyBonusCap}
                    />
                  </label>
                </div>
                <label className="controls">
                  <input
                    type="checkbox"
                    name="leaderboardEnabled"
                    defaultChecked={starConfig.leaderboardEnabled}
                  />
                  Enable Class Leaderboard platform-wide
                </label>
                <button className="button primary justify-self-start">
                  Save Motivation Rules
                </button>
              </form>
            </section>
          )}
        </>
      )}
    </div>
  );
}

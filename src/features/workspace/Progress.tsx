import { useCallback, useEffect, useState } from "react";
import {
  Award,
  Flame,
  History,
  Shield,
  Sprout,
  Star,
  TreePine,
  Trophy,
} from "lucide-react";
import { api } from "../../shared/api";
import type { Props } from "../../app/page-props";
import type { StudentMotivationData } from "../motivation/motivation.model";

export function Progress({ page, state, session, notice }: Props) {
  const [data, setData] = useState<StudentMotivationData | null>(null);
  const [chartTab, setChartTab] = useState<"weekly" | "monthly">("weekly");
  const [boardTab, setBoardTab] = useState<"weekly" | "allTime">("weekly");
  const [showHistory, setShowHistory] = useState(false);

  const load = useCallback(async () => {
    if (!session || session.role !== "student") return;
    try {
      const res = await api<StudentMotivationData>(
        "/motivation/me",
        undefined,
        session.token,
      );
      setData(res);
    } catch {
      /* ignore */
    }
  }, [session]);

  useEffect(() => {
    if (page !== "forest") void load();
  }, [page, load]);

  if (page === "forest") {
    return (
      <section className="panel page-stack">
        <h2>Your study forest</h2>
        <p>
          Each completed quiz plants a sapling. Earn four points on a quiz to
          grow a full tree.
        </p>
        <div className="forest-plot">
          {state.attempts.map((a) =>
            a.score === 4 ? (
              <TreePine size={56} key={a.lesson + a.segment} />
            ) : (
              <Sprout size={39} key={a.lesson + a.segment} />
            ),
          )}
          {!state.attempts.length && (
            <p>Finish a quiz to plant your first sapling.</p>
          )}
        </div>
      </section>
    );
  }

  const toggleOptIn = async (checked: boolean) => {
    if (!session) return;
    try {
      await api(
        "/motivation/privacy",
        { leaderboardOptIn: checked },
        session.token,
        "PUT",
      );
      notice(
        checked
          ? "Joined the Class Leaderboard."
          : "Hidden from the Class Leaderboard.",
      );
      await load();
    } catch (e) {
      notice(e instanceof Error ? e.message : "Could not update privacy.");
    }
  };

  const trend =
    chartTab === "weekly" ? data?.weeklyTrend || [] : data?.monthlyTrend || [];
  const maxBar = Math.max(5, ...trend.map((t) => t.stars));
  const board =
    boardTab === "weekly"
      ? data?.leaderboard.weekly || []
      : data?.leaderboard.allTime || [];

  return (
    <div className="page-stack">
      {data?.justLeveledUp && (
        <section className="panel">
          <h2>
            <Trophy size={20} className="inline" /> Level Up! You reached{" "}
            {data.level}!
          </h2>
          <p>
            Congratulations on unlocking a new milestone on your verified star
            ledger.
          </p>
        </section>
      )}

      {/* Header Card */}
      <section className="panel page-stack">
        <div className="panel-heading">
          <div>
            <span className="week-pill">
              <Star size={14} className="inline" /> Level: {data?.level ?? "Beginner"}
            </span>
            <h2 className="mt-2">★ {data?.totalStars ?? 0} Total Stars</h2>
            <p>{data?.message ?? "Complete lectures, quizzes, and assignments to earn verified stars."}</p>
          </div>
          <div className="controls">
            <span className="week-pill">
              <Flame size={14} className="inline" /> {data?.streak.current ?? 0}
              -day streak (Best: {data?.streak.longest ?? 0})
            </span>
            <span className="week-pill">
              <Shield size={14} className="inline" />{" "}
              {data?.streak.freezeDaysRemaining ?? 2} freeze days left
            </span>
          </div>
        </div>
        <div>
          <div className="panel-heading">
            <small>Progress to {data?.nextLevel ?? "Max Level"}</small>
            <small>{data?.progressPct ?? 0}%</small>
          </div>
          <div
            style={{
              height: 10,
              borderRadius: 999,
              background: "var(--surface-2, #e5e7eb)",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                width: `${data?.progressPct ?? 0}%`,
                height: "100%",
                background: "var(--accent, #2563eb)",
              }}
            />
          </div>
        </div>
      </section>

      {/* Star Breakdown by Source */}
      <div className="page-grid">
        {[
          ["Lectures", data?.breakdown.lecture ?? 0],
          ["Quiz Bonuses", data?.breakdown.quiz ?? 0],
          ["Assignments", data?.breakdown.assignment ?? 0],
          ["Attendance", data?.breakdown.attendance ?? 0],
          ["Mistake Revision", data?.breakdown.mistake ?? 0],
          ["Streaks & Other", (data?.breakdown.streak ?? 0) + (data?.breakdown.other ?? 0)],
        ].map(([label, val]) => (
          <article className="panel" key={String(label)}>
            <p>{label}</p>
            <h3>★ {val}</h3>
          </article>
        ))}
      </div>

      {/* Weekly / Monthly Star Chart + Today's Goals */}
      <div className="page-grid">
        <section className="panel page-stack">
          <div className="panel-heading">
            <h3>Star Trend</h3>
            <div className="controls">
              <button
                type="button"
                className={chartTab === "weekly" ? "button primary" : "button outline"}
                onClick={() => setChartTab("weekly")}
              >
                Weekly
              </button>
              <button
                type="button"
                className={chartTab === "monthly" ? "button primary" : "button outline"}
                onClick={() => setChartTab("monthly")}
              >
                Monthly
              </button>
            </div>
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: `repeat(${Math.max(1, trend.length)}, 1fr)`,
              gap: 8,
              alignItems: "end",
              minHeight: 140,
            }}
          >
            {trend.map((pt) => (
              <div
                key={pt.label}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: 4,
                }}
              >
                <small>{pt.stars}</small>
                <div
                  style={{
                    width: "100%",
                    height: Math.max(8, Math.round((pt.stars / maxBar) * 100)),
                    borderRadius: 6,
                    background: "var(--accent, #2563eb)",
                    opacity: pt.stars > 0 ? 1 : 0.2,
                  }}
                />
                <small>{pt.label}</small>
              </div>
            ))}
          </div>
        </section>

        <section className="panel page-stack">
          <h3>Today&apos;s Goals</h3>
          {data?.todaysGoals.map((g) => (
            <div className="event" key={g.id}>
              <span>
                {g.completed ? "✓ " : "○ "}
                {g.title}
              </span>
              <span className="week-pill">+{g.rewardStars} ★</span>
            </div>
          ))}
          {data && data.challenges.length > 0 && (
            <>
              <h4 className="mt-2">Class Challenges</h4>
              {data.challenges.map((c) => (
                <div className="event" key={c.id}>
                  <span>
                    {c.title} <small>(Due {c.dueDate})</small>
                  </span>
                  <span className="week-pill">+{c.rewardStars} ★</span>
                </div>
              ))}
            </>
          )}
        </section>
      </div>

      {/* Badges & Milestones */}
      <section className="panel page-stack">
        <h3>
          <Award size={16} className="inline" /> Badges & Milestones
        </h3>
        <div className="page-grid">
          {data?.badges.map((b) => (
            <article
              className="panel"
              key={b.id}
              style={{ opacity: b.earned ? 1 : 0.55 }}
            >
              <div className="panel-heading">
                <strong>{b.name}</strong>
                <span className="week-pill">
                  {b.earned ? "Earned" : "Locked"}
                </span>
              </div>
              <p>{b.description}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Class Leaderboard (Opt-In) */}
      {data?.leaderboardEnabled && (
        <section className="panel page-stack">
          <div className="panel-heading">
            <h3>
              <Trophy size={16} className="inline" /> Class Leaderboard
            </h3>
            <div className="controls">
              <label className="controls">
                <input
                  type="checkbox"
                  checked={data.leaderboardOptIn}
                  onChange={(e) => void toggleOptIn(e.target.checked)}
                />
                Show me on leaderboard
              </label>
              <button
                type="button"
                className={boardTab === "weekly" ? "button primary" : "button outline"}
                onClick={() => setBoardTab("weekly")}
              >
                Weekly
              </button>
              <button
                type="button"
                className={boardTab === "allTime" ? "button primary" : "button outline"}
                onClick={() => setBoardTab("allTime")}
              >
                All-Time
              </button>
            </div>
          </div>
          {board.map((row) => (
            <div className="event" key={row.studentId}>
              <span>
                <strong>#{row.rank}</strong> {row.name}
                {row.isMe ? " (You)" : ""} · {row.level}
              </span>
              <span className="week-pill">
                ★ {boardTab === "weekly" ? row.weekly : row.allTime}
              </span>
            </div>
          ))}
          {board.length === 0 && <p>No opted-in students on the leaderboard yet.</p>}
        </section>
      )}

      {/* Auditable Star History */}
      <section className="panel page-stack">
        <div className="panel-heading">
          <h3>
            <History size={16} className="inline" /> Verified Star History
          </h3>
          <button
            type="button"
            className="button outline"
            onClick={() => setShowHistory((s) => !s)}
          >
            {showHistory ? "Hide History" : `Show Ledger (${data?.history.length ?? 0})`}
          </button>
        </div>
        {showHistory &&
          (data?.history.length ? (
            data.history.map((tx) => (
              <div className="event" key={tx.id}>
                <span>
                  <strong>+{tx.amount} ★</strong> · {tx.reason}
                </span>
                <small>{new Date(tx.createdAt).toLocaleDateString()}</small>
              </div>
            ))
          ) : (
            <p>No star transactions recorded yet.</p>
          ))}
      </section>
    </div>
  );
}

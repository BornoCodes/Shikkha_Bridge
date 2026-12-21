import { useState } from "react";
import { type Props } from "../../app/page-props";
import { dateLabel, type CourseRow } from "./learning.model";
import {
  ErrorLine,
  Metrics,
  useLearningActions,
  useLearningData,
} from "./learning-ui";

type Stars = {
  total: number;
  level: string;
  levelStart: number;
  next: number | null;
  nextName: string | null;
  streak: number;
  breakdown: Record<string, number>;
  trend: Array<{ date: string; amount: number }>;
  history: Array<{
    id: string;
    amount: number;
    reason: string;
    createdAt: string;
  }>;
  challenges: Array<{
    id: string;
    title: string;
    ends: string;
    progress: number;
    target: number;
    reward: number;
  }>;
  freezeAvailable: boolean;
  freezesRemaining: number;
  badges: Array<{ name: string; earned: boolean }>;
  goals: Array<{ title: string; stars: number; done: boolean }>;
  optIn: boolean;
  leaderboard: boolean;
};
type Board = {
  rows: Array<{ rank: number; name: string; amount: number; mine: boolean }>;
  position: number | null;
};

export function MyStars({ session }: Props) {
  return session ? (
    <StarsView token={session.token} />
  ) : (
    <section className="panel">
      <h2>My Stars</h2>
      <p>Sign in to earn and track stars from verified learning activity.</p>
    </section>
  );
}
function StarsView({ token }: { token: string }) {
  const actions = useLearningActions(token);
  const [course, setCourse] = useState("");
  const courses = useLearningData<CourseRow[]>(token, "/courses");
  const [weekly, setWeekly] = useState(true),
    [month, setMonth] = useState(false);
  const result = useLearningData<Stars>(token, "/stars", actions.version);
  const data = result.data;
  const board = useLearningData<Board>(
    token,
    data?.optIn && data.leaderboard
      ? "/leaderboard?weekly=" +
          weekly +
          "&course=" +
          encodeURIComponent(course)
      : "",
    actions.version,
  );
  if (!data)
    return (
      <section className="panel">
        <ErrorLine error={result.error} />
        {!result.error && "Loading stars…"}
      </section>
    );
  const trend = data.trend.slice(month ? 0 : -7),
    maximum = Math.max(1, ...trend.map((day) => day.amount));
  return (
    <div className="page-stack learn-page">
      <section className="panel page-stack">
        <h2>{data.level}</h2>
        <Metrics
          items={[
            ["Stars earned", data.total],
            ["Learning streak", data.streak + " days"],
          ]}
        />
        {data.next !== null ? (
          <>
            <progress
              max={data.next - data.levelStart}
              value={data.total - data.levelStart}
              aria-label="Progress to next level"
            />
            <p>
              {data.next - data.total} stars to {data.nextName}.
            </p>
          </>
        ) : (
          <p>You reached the highest level.</p>
        )}
        {data.freezeAvailable && (
          <button
            className="button outline"
            disabled={actions.busy}
            onClick={() => void actions.send("/stars/freeze")}
          >
            Use a streak freeze ({data.freezesRemaining} left)
          </button>
        )}
        <h3>Star sources</h3>
        <Metrics items={Object.entries(data.breakdown)} />
      </section>
      <section className="panel page-stack">
        <h2>Star activity</h2>
        <div className="controls">
          <button
            className="button outline"
            aria-pressed={!month}
            onClick={() => setMonth(false)}
          >
            Past week
          </button>
          <button
            className="button outline"
            aria-pressed={month}
            onClick={() => setMonth(true)}
          >
            Past month
          </button>
        </div>
        <div className="learn-trend" aria-label="Stars earned by day">
          {trend.map((item) => (
            <div
              key={item.date}
              title={item.date + " · " + item.amount + " stars"}
            >
              <span
                style={{
                  height: Math.max(2, (100 * item.amount) / maximum) + "%",
                }}
              />
            </div>
          ))}
        </div>
        <p>
          {trend[0]?.date} to {trend.at(-1)?.date} ·{" "}
          {trend.reduce((sum, item) => sum + item.amount, 0)} stars
        </p>
      </section>
      <section className="panel page-stack">
        <h2>Today's goals</h2>
        <ul className="learn-list">
          {data.goals.map((goal) => (
            <li key={goal.title}>
              {goal.title} · +{goal.stars} stars {goal.done && "· Complete"}
            </li>
          ))}
        </ul>
        <h3>Badges</h3>
        <ul className="learn-list">
          {data.badges.map((item) => (
            <li key={item.name}>
              {item.name} · {item.earned ? "Earned" : "Locked"}
            </li>
          ))}
        </ul>
      </section>
      {data.leaderboard && (
        <section className="panel page-stack">
          <h2>Leaderboard</h2>
          <ErrorLine error={actions.error || board.error} />
          <label className="learn-checks">
            <input
              type="checkbox"
              checked={data.optIn}
              disabled={actions.busy}
              onChange={(event) =>
                void actions.send(
                  "/stars/privacy",
                  { enabled: event.currentTarget.checked },
                  "PATCH",
                )
              }
            />
            Show my name and stars on the leaderboard
          </label>
          {data.optIn && (
            <>
              <label>
                Ranking group
                <select
                  value={course}
                  onChange={(event) => setCourse(event.currentTarget.value)}
                >
                  <option value="">All participating students</option>
                  {courses.data?.map((item) => (
                    <option value={item.id} key={item.id}>
                      {item.title}
                    </option>
                  ))}
                </select>
              </label>
              <div className="controls">
                <button
                  className="button outline"
                  aria-pressed={weekly}
                  onClick={() => setWeekly(true)}
                >
                  Weekly
                </button>
                <button
                  className="button outline"
                  aria-pressed={!weekly}
                  onClick={() => setWeekly(false)}
                >
                  All time
                </button>
              </div>
              {board.data?.position && <p>Your rank {board.data.position}</p>}
              <ul className="learn-list">
                {board.data?.rows.map((row) => (
                  <li key={row.rank}>
                    {row.rank}. {row.name} · {row.amount} stars{" "}
                    {row.mine && "· You"}
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}
      {!!data.challenges.length && (
        <section className="panel page-stack">
          <h2>Class challenges</h2>
          <ul className="learn-list">
            {data.challenges.map((item) => (
              <li key={item.id}>
                {item.title} · {item.progress}/{item.target} · +{item.reward}{" "}
                stars · Due {dateLabel(item.ends)}
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="panel page-stack">
        <h2>Star history</h2>
        {!data.history.length && <p>Verified learning activity earns stars.</p>}
        <ul className="learn-list">
          {data.history.map((item) => (
            <li key={item.id}>
              +{item.amount} stars · {item.reason} · {dateLabel(item.createdAt)}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

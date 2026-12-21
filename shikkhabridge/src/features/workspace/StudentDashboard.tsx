import {
  ArrowRight,
  Atom,
  BookOpen,
  CalendarDays,
  ChevronRight,
  Clock3,
  FileText,
  Flame,
  Layers3,
  MessageCircle,
  Play,
  Sigma,
  Sparkles,
  Target,
} from "lucide-react";
import type { Props } from "../../app/page-props";
import type { dashboardMetrics } from "./dashboard.model";
import { Recommended } from "../learning/LearningReview";
import { segmentComplete } from "./workspace.model";

const subjectIcons = {
  Mathematics: Sigma,
  Science: Atom,
  English: BookOpen,
};
export function StudentDashboard({
  name,
  catalog,
  session,
  state,
  navigate,
  metrics,
}: Pick<Props, "catalog" | "session" | "state" | "navigate"> & {
  name: string;
  metrics: ReturnType<typeof dashboardMetrics>;
}) {
  const { dashboardProgress, weeklyCompletions, score, streak, agenda } =
    metrics;
  return (
    <>
      <div className="page-intro">
        <div>
          <h1>
            Good morning, {name.split(" ")[0]}! <span className="wave">👋</span>
          </h1>
          <p>Here’s what’s happening with your learning today.</p>
        </div>
        <button className="date-pill" onClick={() => navigate("checklist")}>
          <CalendarDays size={17} />{" "}
          {session
            ? new Intl.DateTimeFormat("en", {
                weekday: "long",
                month: "long",
                day: "numeric",
              }).format(new Date())
            : "Monday, February 23"}
        </button>
      </div>
      <section className="hero">
        <div className="hero-art" />
        <div className="hero-content">
          <div className="eyebrow">
            <Sparkles size={14} /> YOUR CATCH-UP PLAN
          </div>
          <h2>
            Bridge the gap,
            <br />
            one lesson at a time.
          </h2>
          <p>
            Pick up where you left off with a personalized plan that moves at
            your pace.
          </p>
          <button className="button coral" onClick={() => navigate("planner")}>
            View my study plan <ArrowRight size={17} />
          </button>
        </div>
      </section>
      {session?.role==="student"&&<Recommended token={session.token} navigate={navigate} compact />}
      <div className="dashboard-grid">
        <div className="left-stack">
          <section>
            <div className="section-head">
              <div>
                <h2>Continue learning</h2>
              </div>
              <button className="text-link" onClick={() => navigate("lessons")}>
                All lessons <ArrowRight size={16} />
              </button>
            </div>
            <div className="lesson-list">
              {catalog.slice(0, 2).map((item) => {
                const Icon =
                  subjectIcons[item.subject as keyof typeof subjectIcons] ||
                  BookOpen;
                const done = item.segments.filter((_, i) =>
                  segmentComplete(state, item, i),
                ).length;
                return (
                  <article className="lesson-row" key={item.id}>
                    <span className={"lesson-symbol " + item.color}>
                      <Icon size={27} />
                    </span>
                    <div className="lesson-info">
                      <small className="subject">
                        {item.subject.toUpperCase()}
                      </small>
                      <h3>{item.title}</h3>
                      <span className="lesson-meta">
                        <Clock3 size={13} /> {item.minutes} min <span>·</span>{" "}
                        {done} of {item.segments.length} segments
                      </span>
                    </div>
                    <div className="lesson-action">
                      <button
                        className="button outline"
                        onClick={() => navigate("lessons", item.id)}
                      >
                        <Play size={14} />
                        {done === item.segments.length
                          ? "Review"
                          : done
                            ? "Resume"
                            : "Start"}
                      </button>
                      <div
                        className="bar"
                        aria-label={done + " segments complete"}
                      >
                        <span
                          style={{
                            width: (done / item.segments.length) * 100 + "%",
                          }}
                        />
                      </div>
                    </div>
                  </article>
                );
              })}
              {!catalog.length && (
                <div className="panel">No lessons are available.</div>
              )}
            </div>
          </section>
          <section className="quick-section">
            <div className="section-head">
              <div>
                <h2>Quick actions</h2>
              </div>
            </div>
            <div className="quick-grid">
              {(
                [
                  ["mistakes", "Mistake Notebook", BookOpen, "mint"],
                  ["flashcards", "Review flashcards", Layers3, "mint"],
                  ["notes", "Browse notes", FileText, "peach"],
                  ["exam", "Practice an exam", Target, "lilac"],
                  ["feedback", "Tutor feedback", MessageCircle, "cream"],
                ] as const
              ).map(([key, label, Icon, color]) => (
                <button
                  className="quick-card"
                  key={key}
                  onClick={() => navigate(key)}
                >
                  <span className={color}>
                    <Icon size={20} />
                  </span>
                  <b>{label}</b>
                  <ChevronRight size={14} />
                </button>
              ))}
            </div>
          </section>
        </div>
        <div className="right-stack">
          <section className="panel progress-card">
            <div className="panel-heading">
              <h2>Weekly progress</h2>
              <span className="week-pill"> This week</span>
            </div>
            <div className="progress-body">
              <div
                className="completion-ring"
                style={{
                  background:
                    "conic-gradient(var(--river) " +
                    dashboardProgress +
                    "%, var(--river-soft) 0)",
                }}
              >
                <div>
                  <strong>{dashboardProgress}%</strong>
                  <small>complete</small>
                </div>
              </div>
              <div className="progress-stats">
                <span>
                  <b>{weeklyCompletions.size}</b> segments done
                </span>
                <span>
                  <b>{score}</b> stars earned
                </span>
                <span>
                  <Flame size={15} /> <b>{streak}</b> day streak
                </span>
              </div>
            </div>
            <button className="panel-link" onClick={() => navigate("progress")}>
              View progress <ArrowRight size={15} />
            </button>
          </section>
          <section className="panel upcoming-card">
            <div className="panel-heading">
              <h2>Coming up</h2>
              <CalendarDays size={18} />
            </div>
            {!agenda.length && <p>No upcoming activities.</p>}
            {agenda.map((event) => (
              <button
                key={event.title}
                className="event"
                onClick={() => navigate(event.route)}
              >
                <span className={"event-date " + event.color}>
                  <b>{event.day}</b>
                  <small>{event.month}</small>
                </span>
                <span>
                  <b>{event.title}</b>
                  <small>{event.detail}</small>
                </span>
                <ChevronRight size={15} />
              </button>
            ))}
            <button
              className="panel-link"
              onClick={() => navigate("checklist")}
            >
              Open Academic Checklist <ArrowRight size={15} />
            </button>
          </section>
        </div>
      </div>
    </>
  );
}

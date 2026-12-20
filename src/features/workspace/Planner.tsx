import { usePlannerController } from "./usePlannerController";
import { ArrowRight, BookOpen, Clock3, Plus } from "lucide-react";
import { dates } from "../../app/demo-data";
import type { Props } from "../../app/page-props";

export function Planner({
  page,
  state,
  change,
  catalog,
  navigate,
  notice,
  session,
}: Props) {
  const {
    budget,
    setBudget,
    pending,
    suggested,
    schedule,
    addActivity,
    removeActivity,
  } = usePlannerController({
    state,
    change,
    catalog,
    notice,
  });
  return (
    <div className="page-stack">
      {page === "planner" && (
        <section className="panel">
          <h2>Your catch-up plan</h2>
          <p>
            Review weaker topics first, then work through your remaining
            segments.
          </p>
          <label className="form-stack mt-2">
            Minutes available today
            <input
              className="max-w-36"
              type="number"
              min="5"
              max="240"
              value={budget}
              onChange={(e) => setBudget(Number(e.target.value))}
            />
          </label>
          {suggested.length > 0 && (
            <ul className="content-list">
              {suggested.map((step) => (
                <li key={step.lesson.id + step.index}>
                  {step.title} · {step.minutes} min
                </li>
              ))}
            </ul>
          )}
          {!suggested.length && pending.length > 0 && (
            <p>Increase your study time to fit the next segment.</p>
          )}
          {pending.map((item) => (
            <div key={item.id} className="event">
              <span className={"event-date " + item.color}>
                <BookOpen size={17} />
              </span>
              <span>
                <b>{item.title}</b>
                <small>
                  {item.subject} · {item.minutes} minutes
                </small>
              </span>
              <button
                className="button outline"
                onClick={() => navigate("lessons", item.id)}
              >
                Study <ArrowRight size={14} />
              </button>
            </div>
          ))}
          {!pending.length && (
            <p>You’re caught up on your available lessons.</p>
          )}
        </section>
      )}
      <article className="panel">
        <h2>
          {page === "planner"
            ? "Schedule a study session"
            : "Personal calendar"}
        </h2>
        <form className="form-stack" onSubmit={addActivity}>
          <label>
            Activity
            <input
              name="title"
              required
              maxLength={120}
              placeholder="e.g. Review photosynthesis"
            />
          </label>
          <label>
            Date and time
            <input name="date" type="datetime-local" required />
          </label>
          <button className="button primary">
            <Plus size={14} /> Add to calendar
          </button>
        </form>
      </article>
      <article className="panel">
        <h2>Upcoming activities</h2>
        {schedule.map((item, index) => (
          <div key={index} className="event">
            <Clock3 size={16} />
            <span>
              <b>{item.title}</b>
              <small>{new Date(item.date).toLocaleString()}</small>
            </span>
            <button
              className="button outline"
              onClick={() => removeActivity(item)}
            >
              Remove
            </button>
          </div>
        ))}
        {!session &&
          dates.map((event) => (
            <button
              className="event"
              key={event.title}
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
            </button>
          ))}
      </article>
    </div>
  );
}

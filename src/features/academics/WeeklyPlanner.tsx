import { useEffect, useRef, useState } from "react";
import type { Props } from "../../app/page-props";
import { Planner as PersonalCalendar } from "../workspace/Planner";
import { PlanPreferences } from "./PlanPreferences";
import {
  AcademicStats,
  useAcademicAction,
  useAcademicClock,
} from "./academic-ui";
import {
  academicApi,
  addDays,
  clockAt,
  goals,
  hours,
  localZone,
  sessionStatuses,
  shortDate,
  timeAndDate,
  weekDays,
  type PlanWeek,
  type Preferences,
  type Preview,
  type Slot,
  type StudySession,
} from "./academic.model";

function Timetable<T extends Slot>({
  week,
  sessions,
  render,
}: {
  week: string;
  sessions: T[];
  render: (session: T, index: number) => React.ReactNode;
}) {
  return (
    <div className="academic-week">
      {weekDays.map((label, index) => {
        const date = addDays(week, index);
        const day = sessions.filter((session) => session.date === date);
        return (
          <section key={date} className="academic-day">
            <h3>
              {label} <span>{shortDate(date)}</span>
            </h3>
            {day.length ? (
              day.map(render)
            ) : (
              <p className="academic-muted">No sessions</p>
            )}
          </section>
        );
      })}
    </div>
  );
}

function SessionTitle({ session }: { session: Slot }) {
  return (
    <>
      <h4>{session.subject}</h4>
      <p>{session.topic}</p>
      <p className="academic-muted">
        {clockAt(session.startsAt, session.timezone)} · {session.minutes} min
      </p>
    </>
  );
}

function PlannerView({
  token,
  subjects,
}: {
  token: string;
  subjects: string[];
}) {
  const [zone] = useState(localZone);
  const [week, setWeek] = useState("");
  const [data, setData] = useState<PlanWeek>();
  const [loadError, setLoadError] = useState("");
  const [version, setVersion] = useState(0);
  const [editor, setEditor] = useState(false);
  const [preview, setPreview] = useState<Preview>();
  const [selected, setSelected] = useState<{
    id: string;
    mode: "study" | "move";
  }>();
  const [deleting, setDeleting] = useState(false);
  const action = useAcademicAction();
  const now = useAcademicClock();
  const activePanel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (editor || preview || selected)
      activePanel.current?.scrollIntoView({ block: "nearest" });
  }, [editor, preview, selected]);
  const url =
    "/plan?" +
    new URLSearchParams({ timezone: zone, ...(week ? { week } : {}) });
  const selectedSession = data?.sessions.find(
    (session) => session.id === selected?.id,
  );

  useEffect(() => {
    let live = true;
    academicApi<PlanWeek>(token, url)
      .then((result) => {
        if (live) {
          setData(result);
          setLoadError("");
        }
      })
      .catch((error: Error) => {
        if (live) setLoadError(error.message);
      });
    return () => {
      live = false;
    };
  }, [token, url, version]);

  const refresh = () => setVersion((current) => current + 1);
  const switchWeek = (week: string) => {
    setWeek(week);
    setEditor(false);
    setPreview(undefined);
    setSelected(undefined);
    setDeleting(false);
  };
  async function generate(preferences: Preferences, variant: number) {
    if (!data) return;
    const result = await action.run(() =>
      academicApi<Preview>(token, "/plan/preview", {
        week: data.week,
        preferences,
        variant,
      }),
    );
    if (result) {
      setPreview(result);
      setEditor(false);
    }
  }
  async function update(session: StudySession, input: object, open = false) {
    await action.run(async () => {
      await academicApi(token, "/sessions/" + session.id, input, "PATCH");
      setData(await academicApi<PlanWeek>(token, url));
      setSelected(open ? { id: session.id, mode: "study" } : undefined);
      setPreview(undefined);
    });
  }

  if (!data)
    return (
      <section className="panel page-stack">
        <h2>Your weekly timetable</h2>
        {loadError ? (
          <>
            <p role="alert">{loadError}</p>
            <button className="button outline" onClick={refresh}>
              Retry
            </button>
          </>
        ) : (
          <p role="status">Loading timetable…</p>
        )}
      </section>
    );
  const completed = data.sessions.filter(
    (session) => session.status === "completed",
  );
  const upcoming = data.sessions.filter(
    (session) =>
      session.status === "scheduled" && Date.parse(session.startsAt) >= now,
  ).length;
  const skipped = data.sessions.filter(
    (session) => session.status === "skipped",
  ).length;
  const percent = data.sessions.length
    ? Math.round((completed.length / data.sessions.length) * 100)
    : 0;
  const initial = data.plan?.preferences ?? {
    subjects: [],
    difficult: [],
    days: [0, 1, 2, 3, 4],
    goal: "revision",
    start: "17:00",
    minutes: 60,
    examDate: null,
    timezone: zone,
  };
  const canGenerate = data.week >= data.currentWeek;

  return (
    <div className="page-stack">
      {(action.error || loadError) && (
        <p className="academic-error" role="alert">
          {action.error || loadError}
        </p>
      )}
      <section className="panel page-stack">
        <div className="panel-heading">
          <h2>Weekly study progress</h2>
          <span className="academic-muted">
            {shortDate(data.week)} – {shortDate(addDays(data.week, 6))}
          </span>
        </div>
        <AcademicStats
          items={[
            [
              "Today’s sessions",
              data.sessions.filter((session) => session.date === data.today)
                .length,
            ],
            ["Completed", completed.length],
            ["Upcoming", upcoming],
            ["Skipped", skipped],
            [
              "Study hours completed",
              hours(completed.reduce((sum, row) => sum + row.minutes, 0)),
            ],
          ]}
        />
        <label className="academic-progress">
          Weekly completion · {percent}%<progress max={100} value={percent} />
        </label>
      </section>
      <section className="panel page-stack">
        <div className="panel-heading">
          <h2>Weekly timetable</h2>
          <span className="academic-muted">{data.timezone}</span>
        </div>
        <div className="controls academic-controls">
          <button
            className="button outline"
            disabled={action.busy}
            onClick={() => switchWeek(addDays(data.week, -7))}
          >
            Previous week
          </button>
          <button
            className="button outline"
            disabled={action.busy}
            onClick={() => switchWeek(data.currentWeek)}
          >
            This week
          </button>
          <button
            className="button outline"
            disabled={action.busy}
            onClick={() => switchWeek(addDays(data.week, 7))}
          >
            Next week
          </button>
          {canGenerate && (
            <button
              className="button primary"
              disabled={action.busy}
              onClick={() => {
                setEditor(true);
                setPreview(undefined);
                setDeleting(false);
              }}
            >
              {data.plan ? "Edit study preferences" : "Create Study Plan"}
            </button>
          )}
          {data.plan && canGenerate && (
            <button
              className="button outline"
              disabled={action.busy}
              onClick={() => void generate(data.plan!.preferences, 1)}
            >
              Regenerate week
            </button>
          )}
          {data.plan && (
            <button
              className="button outline"
              disabled={action.busy}
              onClick={() => setDeleting(!deleting)}
            >
              Delete plan
            </button>
          )}
        </div>
        {deleting && (
          <div className="academic-info">
            <p>
              Delete the plan and its scheduled or ongoing sessions? Completed
              and skipped sessions stay in your history.
            </p>
            <div className="controls academic-controls">
              <button
                className="button primary"
                disabled={action.busy}
                onClick={() =>
                  void action.run(async () => {
                    await academicApi(token, "/plan", undefined, "DELETE");
                    setData(await academicApi<PlanWeek>(token, url));
                    setDeleting(false);
                    setEditor(false);
                    setPreview(undefined);
                    setSelected(undefined);
                  })
                }
              >
                Confirm delete plan
              </button>
              <button
                className="button outline"
                onClick={() => setDeleting(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        )}
        <Timetable
          week={data.week}
          sessions={data.sessions}
          render={(session) => (
            <article key={session.id} className="academic-session">
              <SessionTitle session={session} />
              <span className="academic-status">
                {sessionStatuses[session.status]}
              </span>
              {(session.status === "scheduled" ||
                session.status === "ongoing") && (
                <div className="academic-actions">
                  <button
                    className="text-link"
                    disabled={action.busy}
                    onClick={() =>
                      void update(session, { action: "start" }, true)
                    }
                  >
                    {session.status === "ongoing"
                      ? "Open session"
                      : "Start Session"}
                  </button>
                  <button
                    className="text-link"
                    disabled={action.busy}
                    onClick={() => void update(session, { action: "complete" })}
                  >
                    Mark as Completed
                  </button>
                  <button
                    className="text-link"
                    disabled={action.busy}
                    onClick={() =>
                      setSelected({ id: session.id, mode: "move" })
                    }
                  >
                    Reschedule
                  </button>
                  <button
                    className="text-link"
                    disabled={action.busy}
                    onClick={() => void update(session, { action: "skip" })}
                  >
                    Skip Session
                  </button>
                </div>
              )}
            </article>
          )}
        />
      </section>
      <div ref={activePanel} className="page-stack">
        {selectedSession && selected?.mode === "study" && (
          <section className="panel page-stack" aria-label="Study session">
            <h2>{selectedSession.subject}</h2>
            <p>
              {selectedSession.topic} · Planned duration{" "}
              {selectedSession.minutes} minutes
            </p>
            <div className="controls academic-controls">
              <button
                className="button primary"
                disabled={action.busy}
                onClick={() =>
                  void update(selectedSession, { action: "complete" })
                }
              >
                Mark as Completed
              </button>
              <button
                className="button outline"
                onClick={() => setSelected(undefined)}
              >
                Close session
              </button>
            </div>
          </section>
        )}
        {selectedSession && selected?.mode === "move" && (
          <section className="panel page-stack" aria-label="Reschedule session">
            <h2>Reschedule {selectedSession.subject}</h2>
            <p>
              {timeAndDate(selectedSession.startsAt, selectedSession.timezone)}{" "}
              · {selectedSession.timezone}
            </p>
            <form
              className="academic-form"
              key={selectedSession.id}
              onSubmit={(event) => {
                event.preventDefault();
                const values = new FormData(event.currentTarget);
                void update(selectedSession, {
                  action: "reschedule",
                  date: values.get("date"),
                  time: values.get("time"),
                });
              }}
            >
              <label>
                New date
                <input
                  name="date"
                  type="date"
                  required
                  defaultValue={selectedSession.date}
                />
              </label>
              <label>
                New time
                <input
                  name="time"
                  type="time"
                  required
                  defaultValue={clockAt(
                    selectedSession.startsAt,
                    selectedSession.timezone,
                  )}
                />
              </label>
              <div className="controls academic-controls">
                <button className="button primary" disabled={action.busy}>
                  Save new time
                </button>
                <button
                  type="button"
                  className="button outline"
                  onClick={() => setSelected(undefined)}
                >
                  Cancel
                </button>
              </div>
            </form>
          </section>
        )}
        {editor && (
          <PlanPreferences
            initial={initial}
            subjects={subjects}
            busy={action.busy}
            close={() => setEditor(false)}
            submit={(preferences) => void generate(preferences, 0)}
          />
        )}
        {preview && (
          <section className="panel page-stack" aria-label="Timetable preview">
            <h2>Preview your timetable</h2>
            <p>
              {goals[preview.preferences.goal]} · {preview.preferences.timezone}
            </p>
            <Timetable
              week={preview.week}
              sessions={preview.sessions}
              render={(session, index) => (
                <article className="academic-session" key={index}>
                  <SessionTitle session={session} />
                </article>
              )}
            />
            <div className="controls academic-controls">
              <button
                className="button primary"
                disabled={action.busy}
                onClick={() =>
                  void action.run(async () => {
                    const { sessions, ...request } = preview;
                    await academicApi(token, "/plan", request);
                    setData(await academicApi<PlanWeek>(token, url));
                    setPreview(undefined);
                  })
                }
              >
                Save Plan
              </button>
              <button
                className="button outline"
                disabled={action.busy}
                onClick={() =>
                  void generate(preview.preferences, preview.variant + 1)
                }
              >
                Regenerate Plan
              </button>
              <button
                className="button outline"
                onClick={() => setPreview(undefined)}
              >
                Dismiss preview
              </button>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

export function WeeklyPlanner(props: Props) {
  return (
    <div className="page-stack">
      {props.session?.role === "student" ? (
        <PlannerView
          key={props.session.token}
          token={props.session.token}
          subjects={[
            ...new Set(
              props.catalog.flatMap((lesson) => [lesson.subject, lesson.title]),
            ),
          ]}
        />
      ) : (
        <section className="panel">
          <h2>Weekly study planner</h2>
          <p>Sign in as a student to create and save your timetable.</p>
        </section>
      )}
      <details className="panel">
        <summary className="text-link">
          Catch-up suggestions and personal calendar
        </summary>
        <PersonalCalendar {...props} />
      </details>
    </div>
  );
}

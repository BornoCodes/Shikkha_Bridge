import { useEffect, useState } from "react";
import type { Props } from "../../app/page-props";
import {
  academicApi,
  localDate,
  localZone,
  relativeDeadline,
  taskStatuses,
  taskTypes,
  timeAndDate,
  type Task,
} from "./academic.model";
import {
  AcademicStats,
  useAcademicAction,
  useAcademicClock,
} from "./academic-ui";
import { remindersChanged } from "./useAcademicReminders";

const filters = [
  "All Tasks",
  "Today",
  "Upcoming",
  "Overdue",
  "Completed",
] as const;
type Filter = (typeof filters)[number];

function TaskForm({
  task,
  subjects,
  busy,
  save,
  cancel,
}: {
  task?: Task;
  subjects: string[];
  busy: boolean;
  save: (data: object) => void;
  cancel: () => void;
}) {
  const zone = task?.timezone ?? localZone();
  return (
    <section className="panel page-stack">
      <h2>{task ? "Edit task" : "New academic task"}</h2>
      <form
        className="academic-form"
        onSubmit={(event) => {
          event.preventDefault();
          const fields = Object.fromEntries(new FormData(event.currentTarget));
          save({ ...fields, timezone: zone });
        }}
      >
        <label>
          Task title
          <input
            name="title"
            required
            maxLength={120}
            defaultValue={task?.title}
          />
        </label>
        <label>
          Subject or course
          <input
            name="subject"
            required
            maxLength={120}
            list="academic-task-subjects"
            defaultValue={task?.subject}
          />
        </label>
        <datalist id="academic-task-subjects">
          {subjects.map((subject) => (
            <option value={subject} key={subject} />
          ))}
        </datalist>
        <label>
          Task type
          <select name="type" defaultValue={task?.type ?? "homework"}>
            {Object.entries(taskTypes).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Due date
          <input
            name="dueDate"
            required
            type="date"
            defaultValue={task?.dueDate ?? localDate(new Date(), zone)}
          />
        </label>
        <label>
          Due time
          <input
            name="dueTime"
            required
            type="time"
            defaultValue={task?.dueTime ?? "17:00"}
          />
        </label>
        <label className="academic-wide">
          Notes (optional)
          <textarea
            name="description"
            maxLength={2000}
            defaultValue={task?.description}
          />
        </label>
        <p className="academic-muted academic-wide">
          Deadline time zone {zone}
        </p>
        <div className="controls academic-wide academic-controls">
          <button className="button primary" disabled={busy}>
            Save task
          </button>
          <button type="button" className="button outline" onClick={cancel}>
            Cancel
          </button>
        </div>
      </form>
    </section>
  );
}

function ChecklistView({
  token,
  subjects,
}: {
  token: string;
  subjects: string[];
}) {
  const [tasks, setTasks] = useState<Task[]>();
  const [filter, setFilter] = useState<Filter>("All Tasks");
  const [editing, setEditing] = useState<string>();
  const [deleting, setDeleting] = useState<string>();
  const [loadError, setLoadError] = useState("");
  const [version, setVersion] = useState(0);
  const now = useAcademicClock();
  const action = useAcademicAction();

  useEffect(() => {
    let live = true;
    academicApi<Task[]>(token, "/checklist")
      .then((result) => {
        if (live) {
          setTasks(result);
          setLoadError("");
        }
      })
      .catch((error: Error) => {
        if (live) setLoadError(error.message);
      });
    return () => {
      live = false;
    };
  }, [token, version]);

  const refresh = () => {
    setVersion((value) => value + 1);
    remindersChanged();
  };
  const sorted = tasks ?? [];
  const due = (task: Task) => Date.parse(task.dueAt);
  const isToday = (task: Task) =>
    task.dueDate === localDate(new Date(now), task.timezone);
  const isOpen = (task: Task) => task.status !== "complete";
  const showing = sorted.filter((task) => {
    if (filter === "All Tasks") return true;
    if (filter === "Completed") return !isOpen(task);
    if (filter === "Today") return isOpen(task) && isToday(task);
    if (filter === "Upcoming")
      return isOpen(task) && due(task) > now && !isToday(task);
    return isOpen(task) && due(task) < now;
  });
  const path = (id: string) => "/checklist/" + id;
  const updateStatus = (task: Task, status: Task["status"]) =>
    void action.run(async () => {
      const saved = await academicApi<Task>(
        token,
        path(task.id) + "/status",
        { status },
        "PATCH",
      );
      setTasks((items) =>
        items?.map((item) => (item.id === saved.id ? saved : item)),
      );
      remindersChanged();
    });

  return (
    <div className="page-stack">
      <section className="panel page-stack">
        <div className="panel-heading">
          <h2>Academic tasks</h2>
          <button
            className="button primary"
            disabled={action.busy}
            onClick={() => setEditing("new")}
          >
            Add Task
          </button>
        </div>
        <AcademicStats
          items={[
            [
              "Due today",
              sorted.filter((task) => isOpen(task) && isToday(task)).length,
            ],
            [
              "Overdue",
              sorted.filter((task) => isOpen(task) && due(task) < now).length,
            ],
            ["Completed", sorted.filter((task) => !isOpen(task)).length],
          ]}
        />
        <div className="controls academic-controls" aria-label="Task filters">
          {filters.map((item) => (
            <button
              key={item}
              className={"button " + (filter === item ? "primary" : "outline")}
              aria-pressed={filter === item}
              onClick={() => setFilter(item)}
            >
              {item}
            </button>
          ))}
        </div>
        {(action.error || loadError) && (
          <p className="academic-error" role="alert">
            {action.error || loadError}
          </p>
        )}
        {loadError && (
          <button className="button outline" onClick={refresh}>
            Retry loading tasks
          </button>
        )}
        {!tasks && !loadError && <p role="status">Loading tasks…</p>}
        {tasks && !showing.length && <p>No tasks in this view.</p>}
      </section>
      {editing && (
        <TaskForm
          key={editing}
          task={sorted.find((item) => item.id === editing)}
          subjects={subjects}
          busy={action.busy}
          cancel={() => setEditing(undefined)}
          save={(fields) =>
            void action.run(async () => {
              await academicApi(
                token,
                editing === "new" ? "/checklist" : path(editing),
                fields,
                editing === "new" ? "POST" : "PATCH",
              );
              setEditing(undefined);
              setFilter("All Tasks");
              refresh();
            })
          }
        />
      )}
      {!!showing.length && (
        <ul className="academic-task-list">
          {showing.map((task) => {
            const late = isOpen(task) && due(task) < now;
            const soon =
              isOpen(task) && !late && due(task) - now <= 3 * 86400000;
            return (
              <li
                key={task.id}
                className={
                  "panel academic-task " +
                  (late ? "academic-late" : soon ? "academic-soon" : "")
                }
              >
                <div className="academic-task-title">
                  <input
                    type="checkbox"
                    aria-label={"Complete " + task.title}
                    checked={!isOpen(task)}
                    disabled={action.busy}
                    onChange={(event) =>
                      updateStatus(
                        task,
                        event.currentTarget.checked
                          ? "complete"
                          : "not-started",
                      )
                    }
                  />
                  <h3>{task.title}</h3>
                </div>
                <p>
                  {task.subject} · {taskTypes[task.type]}
                </p>
                <p>
                  {timeAndDate(task.dueAt, task.timezone)} · {task.timezone}
                </p>
                <p className="academic-muted">
                  {!isOpen(task)
                    ? "Complete"
                    : late
                      ? "Overdue · " + relativeDeadline(task.dueAt, now)
                      : "Due " + relativeDeadline(task.dueAt, now)}
                </p>
                {task.description && (
                  <p className="academic-task-notes">{task.description}</p>
                )}
                <div className="controls academic-controls">
                  <label>
                    Status
                    <select
                      aria-label={"Status for " + task.title}
                      value={task.status}
                      disabled={action.busy}
                      onChange={(event) =>
                        updateStatus(
                          task,
                          event.currentTarget.value as Task["status"],
                        )
                      }
                    >
                      {Object.entries(taskStatuses).map(([status, label]) => (
                        <option value={status} key={status}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    className="button outline"
                    disabled={action.busy}
                    onClick={() => {
                      setDeleting(undefined);
                      setEditing(task.id);
                    }}
                  >
                    Edit task
                  </button>
                  <button
                    className="button outline"
                    disabled={action.busy}
                    onClick={() => setDeleting(task.id)}
                  >
                    Delete task
                  </button>
                </div>
                {deleting === task.id && (
                  <div className="academic-info">
                    <p>Delete this task and its reminders?</p>
                    <div className="controls academic-controls">
                      <button
                        className="button primary"
                        disabled={action.busy}
                        onClick={() =>
                          void action.run(async () => {
                            await academicApi(
                              token,
                              path(task.id),
                              undefined,
                              "DELETE",
                            );
                            if (editing === task.id) setEditing(undefined);
                            setDeleting(undefined);
                            refresh();
                          })
                        }
                      >
                        Confirm delete task
                      </button>
                      <button
                        className="button outline"
                        onClick={() => setDeleting(undefined)}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function AcademicChecklist({ session, catalog }: Props) {
  if (session?.role !== "student")
    return (
      <section className="panel">
        <h2>Academic tasks</h2>
        <p>Sign in as a student to track tasks and receive reminders.</p>
      </section>
    );
  return (
    <ChecklistView
      key={session.token}
      token={session.token}
      subjects={[...new Set(catalog.map((lesson) => lesson.subject))]}
    />
  );
}

import { useState } from "react";
import { Bookmark, Download, Play, Search } from "lucide-react";
import { createPortal } from "react-dom";
import type { Props } from "../../app/page-props";
import { dateLabel, formatTime, learn, videoLink } from "./learning.model";
import {
  ErrorLine,
  Metrics,
  useLearningActions,
  useLearningData,
} from "./learning-ui";
import { NotebookRevision } from "./NotebookRevision";
import {
  notebookStatuses,
  type NotebookData,
  type NotebookEntry,
  type NotebookStatus,
} from "./notebook.model";
import "./notebook.css";

const distinct = (items: string[]) =>
  [...new Set(items)].sort((a, b) => a.localeCompare(b));
const segmentKey = (item: NotebookEntry) => item.course + ":" + item.topic;
const dateKey = (date: string) => new Date(date).toLocaleDateString("en-CA");

export function NotebookAnswers({ entry }: { entry: NotebookEntry }) {
  const { question } = entry;
  return (
    <>
      {question.options.length > 0 && (
        <ul className="learn-list notebook-options">
          {question.options.map((option) => {
            const correct = question.accepted.includes(option);
            const selected = entry.answer === option;
            return (
              <li
                key={option}
                className={
                  correct
                    ? "notebook-correct"
                    : selected
                      ? "notebook-wrong"
                      : ""
                }
              >
                {option}
                {correct
                  ? " · Correct answer"
                  : selected
                    ? " · Your incorrect choice"
                    : ""}
              </li>
            );
          })}
        </ul>
      )}
      <p>
        <b>Your incorrect answer:</b> {entry.answer}
      </p>
      <p>
        <b>Correct answer:</b> {question.accepted.join(" / ")}
      </p>
      <p>{question.explanation}</p>
    </>
  );
}

function NotebookInsights({ entries, history }: NotebookData) {
  const byTopic = new Map<string, { title: string; count: number }>();
  for (const item of entries) {
    const key = segmentKey(item);
    const old = byTopic.get(key);
    byTopic.set(key, {
      title: item.topicTitle,
      count: (old?.count ?? 0) + item.wrongCount,
    });
  }
  const topics = [...byTopic.values()].sort((a, b) => b.count - a.count);
  const weeks = new Map<string, { wrong: number; total: number }>();
  for (const event of history) {
    const date = new Date(event.at);
    date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
    const key = date.toLocaleDateString("en-CA");
    const row = weeks.get(key) ?? { wrong: 0, total: 0 };
    row.wrong += Number(event.outcome === "wrong");
    row.total++;
    weeks.set(key, row);
  }
  const trend = [...weeks.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-10);
  const next = entries
    .filter((item) => item.status !== "mastered")
    .sort(priority)[0];
  return (
    <>
      <Metrics
        items={[
          ["Total mistakes", entries.length],
          [
            "Unresolved",
            entries.filter((item) => item.status !== "mastered").length,
          ],
          [
            "Mastered",
            entries.filter((item) => item.status === "mastered").length,
          ],
          ["Weakest topic", topics[0]?.title ?? "—"],
        ]}
      />
      {next && (
        <p className="notebook-priority">
          <b>Suggested first revision:</b> {next.topicTitle} · {next.wrongCount}{" "}
          incorrect {next.wrongCount === 1 ? "answer" : "answers"}
        </p>
      )}
      {topics.length > 0 && (
        <div className="notebook-charts">
          <section className="panel" aria-label="Weak Topics chart">
            <h3>Weak Topics</h3>
            <ul className="notebook-chart-list">
              {topics.slice(0, 5).map((topic, i) => (
                <li key={i}>
                  <label>
                    {topic.title} <b>{topic.count}</b>
                    <meter min={0} max={topics[0].count} value={topic.count} />
                  </label>
                </li>
              ))}
            </ul>
          </section>
          <section className="panel">
            <h3>Mistake Trend</h3>
            <p>Saved incorrect answers by week</p>
            <div
              className="notebook-trend"
              aria-label="Weekly mistake trend graph"
            >
              {trend.map(([week, row]) => (
                <div
                  key={week}
                  title={"Week of " + week + ": " + row.wrong + " mistakes"}
                >
                  <b>{row.wrong}</b>
                  <meter
                    min={0}
                    max={Math.max(1, ...trend.map(([, week]) => week.wrong))}
                    value={row.wrong}
                    aria-label={week + ": " + row.wrong + " mistakes"}
                  />
                  <small>{week.slice(5)}</small>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </>
  );
}

const priority = (a: NotebookEntry, b: NotebookEntry) =>
  b.wrongCount - a.wrongCount || a.firstWrong.localeCompare(b.firstWrong);

function NotebookDetail({
  item,
  token,
  navigate,
  changed,
  close,
}: {
  item: NotebookEntry;
  token: string;
  navigate: Props["navigate"];
  changed: (entry: NotebookEntry) => void;
  close: () => void;
}) {
  const [note, setNote] = useState(item.note ?? "");
  const actions = useLearningActions(token);
  return (
    <section className="panel page-stack">
      <button className="text-link" onClick={close}>
        Back to notebook
      </button>
      <h2>{item.question.prompt}</h2>
      <NotebookAnswers entry={item} />
      {item.videoAvailable ? (
        <button
          className="button outline"
          onClick={() =>
            videoLink(
              navigate,
              item.course,
              item.topic,
              item.question.timestamp,
              item.end ?? undefined,
            )
          }
        >
          <Play size={16} /> Watch Related Video ·{" "}
          {formatTime(item.question.timestamp)}
          {item.end !== null && "–" + formatTime(item.end)}
        </button>
      ) : (
        <p>Related video unavailable.</p>
      )}
      <form
        className="page-stack"
        onSubmit={(event) => {
          event.preventDefault();
          void actions
            .send<NotebookEntry>("/notebook/" + item.id, { note }, "PATCH")
            .then((entry) => {
              if (entry) changed(entry);
            });
        }}
      >
        <label>
          Personal note
          <textarea
            maxLength={2000}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </label>
        <button
          className="button primary"
          disabled={actions.busy || note === (item.note ?? "")}
        >
          Save note
        </button>
      </form>
      <ErrorLine error={actions.error} />
    </section>
  );
}

function NotebookWorkspace({
  token,
  navigate,
  lessonId,
}: Pick<Props, "navigate" | "lessonId"> & { token: string }) {
  const params = new URLSearchParams(location.hash.split("?")[1]);
  const [course, setCourse] = useState("");
  const [lesson, setLesson] = useState(lessonId);
  const [topic, setTopic] = useState(
    params.has("segment") ? lessonId + ":" + params.get("segment") : "",
  );
  const [status, setStatus] = useState<"active" | "all" | NotebookStatus>(
    "active",
  );
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sort, setSort] = useState("new");
  const [bookmarks, setBookmarks] = useState(false);
  const [detail, setDetail] = useState("");
  const [queue, setQueue] = useState<NotebookEntry[]>();
  const [refresh, setRefresh] = useState(0);
  const [updates, setUpdates] = useState<Record<string, NotebookEntry | null>>(
    {},
  );
  const actions = useLearningActions(token);
  const { data, error } = useLearningData<NotebookData>(
    token,
    "/notebook",
    refresh,
  );
  const entries = (data?.entries ?? []).flatMap((entry) =>
    updates[entry.id] === null ? [] : [updates[entry.id] ?? entry],
  );
  const lessons = new Map(
    entries
      .filter((item) => !course || item.subject === course)
      .map((item) => [item.course, item.courseTitle]),
  );
  const topics = new Map(
    entries
      .filter(
        (item) =>
          lessons.has(item.course) && (!lesson || item.course === lesson),
      )
      .map((item) => [segmentKey(item), item.topicTitle]),
  );
  const words = search.trim().toLocaleLowerCase();
  const visible = entries
    .filter(
      (item) =>
        (!course || item.subject === course) &&
        (!lesson || item.course === lesson) &&
        (!topic || segmentKey(item) === topic) &&
        (!bookmarks || item.bookmarked) &&
        (status === "all" ||
          (status === "active"
            ? item.status !== "mastered"
            : status === item.status)) &&
        (!from || dateKey(item.lastWrong) >= from) &&
        (!to || dateKey(item.lastWrong) <= to) &&
        (!words ||
          [
            item.question.prompt,
            item.question.explanation,
            item.topicTitle,
            item.note,
            item.answer,
          ].some((value) => value?.toLocaleLowerCase().includes(words))),
    )
    .sort(
      sort === "repeated"
        ? priority
        : sort === "oldest"
          ? (a, b) =>
              Number(a.status === "mastered") -
                Number(b.status === "mastered") ||
              a.firstWrong.localeCompare(b.firstWrong)
          : (a, b) => b.lastWrong.localeCompare(a.lastWrong),
    );
  const selected = entries.find((item) => item.id === detail);
  const update = (entry: NotebookEntry) =>
    setUpdates((current) => ({ ...current, [entry.id]: entry }));
  const reload = () => {
    setUpdates({});
    setRefresh((value) => value + 1);
  };
  if (queue)
    return (
      <NotebookRevision
        token={token}
        queue={queue}
        target={data?.masteryTarget ?? 3}
        onChange={update}
        close={() => {
          setQueue(undefined);
          reload();
        }}
      />
    );
  if (selected)
    return (
      <NotebookDetail
        key={selected.id}
        item={selected}
        token={token}
        navigate={navigate}
        changed={update}
        close={() => setDetail("")}
      />
    );

  return (
    <div className="page-stack notebook">
      <ErrorLine error={actions.error || error} />
      {!data && !error && <p role="status">Loading your notebook…</p>}
      {error && (
        <button className="button outline" onClick={reload}>
          Try again
        </button>
      )}
      {data && (
        <>
          <NotebookInsights {...data} entries={entries} />
          <section className="panel page-stack">
            <div className="controls">
              {(
                [
                  ["active", "Unresolved"],
                  ["mastered", "Mastered"],
                  ["all", "All mistakes"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  className={
                    "button " + (status === key ? "primary" : "outline")
                  }
                  aria-pressed={status === key}
                  onClick={() => setStatus(key)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="notebook-filters">
              <label>
                <span>
                  <Search size={15} /> Search mistakes
                </span>
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </label>
              <label>
                Course or subject
                <select
                  value={course}
                  onChange={(event) => {
                    setCourse(event.target.value);
                    setLesson("");
                    setTopic("");
                  }}
                >
                  <option value="">All courses</option>
                  {distinct(entries.map((item) => item.subject)).map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </select>
              </label>
              <label>
                Lesson
                <select
                  value={lesson}
                  onChange={(event) => {
                    setLesson(event.target.value);
                    setTopic("");
                  }}
                >
                  <option value="">All lessons</option>
                  {[...lessons].map(([id, title]) => (
                    <option key={id} value={id}>
                      {title}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Topic
                <select
                  value={topic}
                  onChange={(event) => setTopic(event.target.value)}
                >
                  <option value="">All topics</option>
                  {[...topics].map(([id, title]) => (
                    <option key={id} value={id}>
                      {title}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Status
                <select
                  value={status}
                  onChange={(event) =>
                    setStatus(event.target.value as typeof status)
                  }
                >
                  <option value="active">Unresolved</option>
                  <option value="all">All statuses</option>
                  {Object.entries(notebookStatuses).map(([key, label]) => (
                    <option value={key} key={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                From date
                <input
                  type="date"
                  value={from}
                  onChange={(event) => setFrom(event.target.value)}
                />
              </label>
              <label>
                To date
                <input
                  type="date"
                  min={from || undefined}
                  value={to}
                  onChange={(event) => setTo(event.target.value)}
                />
              </label>
              <label>
                Sort
                <select
                  value={sort}
                  onChange={(event) => setSort(event.target.value)}
                >
                  <option value="new">Newest</option>
                  <option value="repeated">Most repeated</option>
                  <option value="oldest">Oldest unresolved</option>
                </select>
              </label>
              <label className="notebook-checkbox">
                <input
                  type="checkbox"
                  checked={bookmarks}
                  onChange={(event) => setBookmarks(event.target.checked)}
                />{" "}
                Bookmarks only
              </label>
            </div>
            <div className="controls">
              <button
                className="button primary"
                disabled={!visible.length}
                onClick={() => setQueue(visible)}
              >
                Start revision ({visible.length})
              </button>
              <button
                className="button outline"
                disabled={!visible.length}
                onClick={() => window.print()}
              >
                <Download size={16} /> Export PDF
              </button>
            </div>
          </section>
          {!visible.length && (
            <p className="panel">
              {entries.length
                ? "No mistakes match these filters."
                : "Incorrect answers from graded quizzes and exams will appear here."}
            </p>
          )}
          {visible.map((item) => (
            <article className="panel page-stack" key={item.id}>
              <div className="controls">
                <b>{notebookStatuses[item.status]}</b>
                <small>
                  {item.wrongCount} incorrect · {dateLabel(item.lastWrong)}
                </small>
              </div>
              <h3>{item.question.prompt}</h3>
              <p>
                {item.subject} · {item.courseTitle} · {item.topicTitle}
              </p>
              <NotebookAnswers
                entry={{ ...item, question: { ...item.question, options: [] } }}
              />
              {!item.videoAvailable && (
                <small>Related video unavailable.</small>
              )}
              {item.note && (
                <p>
                  <b>Personal note:</b> {item.note}
                </p>
              )}
              <div className="controls">
                <button
                  className="button outline"
                  onClick={() => {
                    setDetail(item.id);
                    if (item.status === "new")
                      void learn<NotebookEntry>(
                        token,
                        "/notebook/" + item.id,
                        { review: true },
                        "PATCH",
                      )
                        .then(() => setRefresh((value) => value + 1))
                        .catch(() => {});
                  }}
                >
                  View details
                </button>
                <button
                  className="button outline"
                  aria-pressed={item.bookmarked}
                  disabled={actions.busy}
                  onClick={() =>
                    void actions
                      .send<NotebookEntry>(
                        "/notebook/" + item.id,
                        { bookmarked: !item.bookmarked },
                        "PATCH",
                      )
                      .then((result) => {
                        if (result) update(result);
                      })
                  }
                >
                  <Bookmark size={16} />
                  {item.bookmarked ? "Bookmarked" : "Bookmark"}
                </button>
                <button
                  className="button outline"
                  disabled={actions.busy}
                  onClick={() => {
                    if (window.confirm("Delete this entry from your notebook?"))
                      void actions
                        .run(() =>
                          learn<{ ok: boolean }>(
                            token,
                            "/notebook/" + item.id,
                            undefined,
                            "DELETE",
                          ),
                        )
                        .then((result) => {
                          if (result)
                            setUpdates((current) => ({
                              ...current,
                              [item.id]: null,
                            }));
                        });
                  }}
                >
                  Delete entry
                </button>
              </div>
            </article>
          ))}
          {createPortal(
            <div className="notebook-print">
              <h1>Mistake Notebook</h1>
              <p>{visible.length} selected entries</p>
              {visible.map((entry) => (
                <article key={entry.id}>
                  <h2>{entry.question.prompt}</h2>
                  <p>
                    {entry.courseTitle} · {entry.topicTitle} ·{" "}
                    {notebookStatuses[entry.status]} ·{" "}
                    {dateLabel(entry.lastWrong)}
                  </p>
                  <NotebookAnswers entry={entry} />
                  {entry.note && (
                    <p>
                      <b>Personal note:</b> {entry.note}
                    </p>
                  )}
                </article>
              ))}
            </div>,
            document.body,
          )}
        </>
      )}
    </div>
  );
}

export function MistakeNotebook({ session, navigate, lessonId }: Props) {
  return session?.role === "student" ? (
    <NotebookWorkspace
      key={session.token + lessonId + location.hash}
      token={session.token}
      navigate={navigate}
      lessonId={lessonId}
    />
  ) : (
    <section className="panel">
      <h2>Sign in to continue</h2>
      <p>Open the account menu to access your personal notebook.</p>
    </section>
  );
}

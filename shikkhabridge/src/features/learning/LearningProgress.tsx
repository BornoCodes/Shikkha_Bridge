import { useState } from "react";
import type { Props } from "../../app/page-props";
import { Progress as OldProgress } from "../workspace/Progress";
import { dateLabel, learn, videoLink, type CourseRow } from "./learning.model";
import {
  downloadPdf,
  ErrorLine,
  Metrics,
  readPdf,
  useLearningActions,
  useLearningData,
} from "./learning-ui";

type Progress = {
  course: { id: string; title: string };
  score: number | null;
  minimum: number;
  deficit: number | null;
  classAverage: number | null;
  attendance: {
    held: number;
    attended: number;
    missed: number;
    excused: number;
    rate: number | null;
    meetings: Array<{ id: string; title: string; when: string }>;
    records: Array<{ meeting: string; status: string }>;
    leave: Array<{ meeting: string; decision: string }>;
  };
  quizzes: Array<{
    id: string;
    topic: number;
    score: number;
    marks: number;
    percent: number;
    date: string;
  }>;
  lectures: Array<{
    index: number;
    title: string;
    start: number;
    end: number | null;
    status: string;
    average: number | null;
    attempts: number;
    quizDue: string | null;
  }>;
  assignments: Array<{
    id: string;
    title: string;
    description: string;
    status: string;
    due: string;
    marks: number;
    allowLate: boolean;
    hasAttachment: boolean;
    draft?: string;
    history: Array<{
      id: string;
      text: string;
      late: boolean;
      score: number | null;
      feedback: string | null;
      createdAt: string;
    }>;
  }>;
  components: Array<number | null>;
  lectureRate: number | null;
  last: number;
  scoredVideoMinutes: number;
  resumeAt: number | null;
  playbackMinutes: number;
  streak: number;
};
const show = (amount: number | null) => (amount === null ? "—" : amount + "%");
const tabs = [
  "Overview",
  "Attendance",
  "Quizzes",
  "Assignments",
  "Lectures",
] as const;
function deadline(value: string) {
  const remaining = Date.parse(value) - Date.now();
  if (remaining < 0) return "Deadline passed";
  return remaining > 86400000
    ? Math.ceil(remaining / 86400000) + " days left"
    : Math.ceil(remaining / 3600000) + " hours left";
}

function CourseProgress({
  token,
  id,
  tab,
  navigate,
}: {
  token: string;
  id: string;
  tab: (typeof tabs)[number];
  navigate: Props["navigate"];
}) {
  const actions = useLearningActions(token);
  const result = useLearningData<Progress>(
    token,
    "/courses/" + id + "/trackers",
    actions.version,
    30000,
  );
  const data = result.data;
  if (!data)
    return (
      <section className="panel">
        <ErrorLine error={result.error} />
        {!result.error && "Loading course progress…"}
      </section>
    );
  return (
    <section className="panel page-stack">
      <h2>{data.course.title}</h2>
      <ErrorLine error={actions.error} />
      {tab === "Overview" && (
        <>
          <Metrics
            items={[
              ["Course progress", show(data.score)],
              ["Attendance", show(data.attendance.rate)],
              ["Quiz average", show(data.components[1])],
              [
                "Assignments submitted",
                data.assignments.filter((item) => item.history.length).length +
                  " / " +
                  data.assignments.length,
              ],
              ["Lectures completed", show(data.lectureRate)],
            ]}
          />
          {data.classAverage !== null && (
            <p>Anonymous class quiz average {data.classAverage}%</p>
          )}
          <h3>Needs Attention</h3>
          <ul className="learn-list">
            {data.attendance.rate !== null &&
              data.attendance.rate < data.minimum && (
                <li>Attendance below {data.minimum}%.</li>
              )}
            {data.assignments
              .filter((item) => item.status === "Overdue")
              .map((item) => (
                <li key={item.id}>{item.title} · Assignment overdue</li>
              ))}
            {data.lectures
              .filter((item) => item.status !== "Completed")
              .map((item) => (
                <li key={item.index}>
                  {item.title} ·{" "}
                  {item.attempts ? "Lecture unfinished" : "Quiz pending"}
                </li>
              ))}
          </ul>
        </>
      )}
      {tab === "Attendance" && (
        <>
          <Metrics
            items={[
              ["Sessions held", data.attendance.held],
              ["Attended", data.attendance.attended],
              ["Missed", data.attendance.missed],
              ["Excused", data.attendance.excused],
              ["Attendance", show(data.attendance.rate)],
            ]}
          />
          {data.attendance.rate !== null &&
            data.attendance.rate < data.minimum && (
              <p role="alert">
                {data.deficit === null
                  ? "Prior absences prevent reaching 100% without an excusal."
                  : `Attend ${data.deficit} more consecutive sessions to reach ${data.minimum}%.`}
              </p>
            )}
          <ul className="learn-list">
            {data.attendance.meetings.map((item) => {
              const status =
                data.attendance.records.find(
                  (record) => record.meeting === item.id,
                )?.status ?? "Awaiting attendance";
              const leave = data.attendance.leave.find(
                (row) => row.meeting === item.id,
              );
              return (
                <li key={item.id}>
                  <b>{item.title}</b> · {dateLabel(item.when)} · {status}
                  {leave && <p>Leave request: {leave.decision}</p>}
                  {!["present", "late", "excused"].includes(status) && (
                    <details>
                      <summary>Request an excused absence</summary>
                      <form
                        className="learn-form"
                        onSubmit={(event) => {
                          event.preventDefault();
                          const fields = new FormData(event.currentTarget);
                          void actions.run(async () =>
                            learn(token, "/meetings/" + item.id + "/leave", {
                              reason: fields.get("reason"),
                              proof: await readPdf(fields.get("proof")),
                            }),
                          );
                        }}
                      >
                        <label>
                          Reason
                          <textarea name="reason" required maxLength={1200} />
                        </label>
                        <label>
                          Proof (PDF, optional)
                          <input
                            name="proof"
                            type="file"
                            accept="application/pdf"
                          />
                        </label>
                        <button
                          className="button primary"
                          disabled={actions.busy}
                        >
                          Send leave request
                        </button>
                      </form>
                    </details>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
      {tab === "Quizzes" && (
        <>
          <Metrics
            items={[
              ["Average", show(data.components[1])],
              [
                "Best",
                data.quizzes.length
                  ? Math.max(...data.quizzes.map((item) => item.percent)) + "%"
                  : "—",
              ],
              ["Attempts", data.quizzes.length],
            ]}
          />
          <div className="learn-trend" aria-label="Recent quiz results">
            {data.quizzes
              .slice(0, 14)
              .reverse()
              .map((row) => (
                <div
                  key={row.id}
                  title={dateLabel(row.date) + " · " + row.percent + "%"}
                >
                  <span style={{ height: Math.max(3, row.percent) + "%" }} />
                </div>
              ))}
          </div>
          <ul className="learn-list">
            {data.quizzes.map((row) => (
              <li key={row.id}>
                {data.lectures[row.topic]?.title} · {row.score}/{row.marks} ·{" "}
                {row.percent >= 50 ? "Passed" : "Below pass mark"} ·{" "}
                {dateLabel(row.date)}
              </li>
            ))}
          </ul>
          <h3>Topic accuracy and pending quizzes</h3>
          <ul className="learn-list">
            {data.lectures.map((row) => (
              <li key={row.index}>
                {row.title} ·{" "}
                {row.attempts
                  ? show(row.average) + " across " + row.attempts + " attempts"
                  : "Pending quiz"}
                {row.quizDue &&
                  row.attempts === 0 &&
                  " · Due " + dateLabel(row.quizDue)}
              </li>
            ))}
          </ul>
          <button
            className="button outline"
            onClick={() => navigate("mistakes")}
          >
            Review Mistake Notebook
          </button>
        </>
      )}
      {tab === "Assignments" && (
        <ul className="learn-list">
          {data.assignments.map((item) => (
            <li key={item.id}>
              <h3>{item.title}</h3>
              <p>{item.description}</p>
              <p>
                {dateLabel(item.due)} · {deadline(item.due)} · {item.status} ·{" "}
                {item.marks} marks
              </p>
              {item.hasAttachment && (
                <button
                  className="button outline"
                  onClick={() =>
                    void actions.run(async () => {
                      const file = await learn<{ pdf: string }>(
                        token,
                        "/assignments/" + item.id + "/attachment",
                      );
                      downloadPdf(file.pdf, item.title);
                    })
                  }
                >
                  Download instructions
                </button>
              )}
              {item.history.length > 0 && (
                <ul className="learn-list">
                  {item.history.map((row) => (
                    <li key={row.id}>
                      {dateLabel(row.createdAt)} ·{" "}
                      {row.late ? "Late" : "On time"}{" "}
                      {row.score !== null &&
                        " · " + row.score + "/" + item.marks}{" "}
                      {row.feedback && " · " + row.feedback}
                    </li>
                  ))}
                </ul>
              )}
              {(item.allowLate || Date.parse(item.due) > Date.now()) && (
                <details>
                  <summary>Write or upload a submission</summary>
                  <form
                    className="learn-form"
                    onSubmit={(event) => {
                      event.preventDefault();
                      const form = new FormData(event.currentTarget);
                      const draft =
                        (
                          event.nativeEvent as SubmitEvent
                        ).submitter?.getAttribute("value") === "draft";
                      void actions.run(async () =>
                        learn(
                          token,
                          "/assignments/" +
                            item.id +
                            (draft ? "/draft" : "/submit"),
                          {
                            text: form.get("text"),
                            attachment: draft
                              ? undefined
                              : await readPdf(form.get("file")),
                          },
                        ),
                      );
                    }}
                  >
                    <label className="learn-wide">
                      Written submission
                      <textarea
                        name="text"
                        maxLength={12000}
                        defaultValue={item.draft}
                      />
                    </label>
                    <label>
                      PDF submission (optional)
                      <input type="file" name="file" accept="application/pdf" />
                    </label>
                    <div className="controls">
                      <button
                        className="button outline"
                        value="draft"
                        disabled={actions.busy}
                      >
                        Save draft
                      </button>
                      <button
                        className="button primary"
                        disabled={actions.busy}
                      >
                        Submit assignment
                      </button>
                    </div>
                  </form>
                </details>
              )}
            </li>
          ))}
        </ul>
      )}
      {tab === "Lectures" && (
        <>
          <Metrics
            items={[
              ["Completion", show(data.lectureRate)],
              ["Playback recorded", data.playbackMinutes + " min"],
              ["Verified segment duration", data.scoredVideoMinutes + " min"],
              ["Quiz learning streak", data.streak + " days"],
            ]}
          />
          <progress
            max={100}
            value={data.lectureRate ?? 0}
            aria-label="Lecture completion"
          />
          <button
            className="button primary"
            onClick={() =>
              videoLink(
                navigate,
                id,
                data.last,
                data.resumeAt ?? data.lectures[data.last]?.start,
              )
            }
          >
            Continue where you left off
          </button>
          <ul className="learn-list">
            {data.lectures.map((row) => (
              <li key={row.index}>
                <b>{row.title}</b> · {row.status}
                <button
                  className="text-link"
                  onClick={() => videoLink(navigate, id, row.index, row.start)}
                >
                  Open lecture
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
export function LearningProgress(props: Props) {
  if (!props.session) return <OldProgress {...props} />;
  return (
    <ProgressView
      token={props.session.token}
      catalog={props.catalog}
      navigate={props.navigate}
      assignmentsOnly={props.page === "assignments"}
    />
  );
}

export function ProgressView({
  token,
  catalog,
  navigate,
  assignmentsOnly = false,
}: {
  token: string;
  catalog: Props["catalog"];
  navigate: Props["navigate"];
  assignmentsOnly?: boolean;
}) {
  const [course, setCourse] = useState(""),
    [join, setJoin] = useState(""),
    [tab, setTab] = useState<(typeof tabs)[number]>("Overview");
  const actions = useLearningActions(token);
  const list = useLearningData<CourseRow[]>(token, "/courses", actions.version);
  const selected = course
    ? list.data?.filter((item) => item.id === course)
    : list.data;
  const available = catalog.filter(
    (item) => !list.data?.some((row) => row.id === item.id),
  );
  return (
    <div className="page-stack learn-page">
      <section className="panel page-stack">
        <h2>{assignmentsOnly ? "Teacher assignments" : "Course trackers"}</h2>
        <ErrorLine error={actions.error || list.error} />
        <div className="learn-form">
          <label>
            View course
            <select
              value={course}
              onChange={(event) => setCourse(event.currentTarget.value)}
            >
              <option value="">All courses</option>
              {list.data?.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title}
                </option>
              ))}
            </select>
          </label>
          {available.length > 0 && (
            <>
              <label>
                Available courses
                <select
                  value={join}
                  onChange={(event) => setJoin(event.currentTarget.value)}
                >
                  <option value="">Choose a course to join</option>
                  {available.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.title}
                    </option>
                  ))}
                </select>
              </label>
              <button
                className="button primary"
                disabled={actions.busy || !join}
                onClick={() =>
                  void actions.run(async () => {
                    await learn(token, "/courses/" + join + "/join", {});
                    setCourse(join);
                    setJoin("");
                  })
                }
              >
                Join course
              </button>
            </>
          )}
        </div>
        {!assignmentsOnly && (
          <div className="controls learn-controls">
            {tabs.map((item) => (
              <button
                key={item}
                className={"button " + (item === tab ? "primary" : "outline")}
                onClick={() => setTab(item)}
              >
                {item}
              </button>
            ))}
          </div>
        )}
      </section>
      {selected?.length === 0 && (
        <p>Join a course or complete a graded activity to get started.</p>
      )}
      {selected?.map((item) => (
        <CourseProgress
          key={item.id}
          token={token}
          id={item.id}
          tab={assignmentsOnly ? "Assignments" : tab}
          navigate={navigate}
        />
      ))}
    </div>
  );
}

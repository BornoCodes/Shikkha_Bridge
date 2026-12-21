import { useEffect, useState, type FormEvent } from "react";
import { api } from "../../shared/api";
import type { Lesson } from "../lessons/lesson.model";
import type { Props } from "../../app/page-props";
import {
  dateLabel,
  learn,
  questionNames,
  type PaperQuestion,
} from "./learning.model";
import {
  downloadPdf,
  ErrorLine,
  Metrics,
  readPdf,
  saveDownload,
  useLearningActions,
  useLearningData,
} from "./learning-ui";

type Policy = {
  weights: Record<string, number>;
  progressWeights: number[];
  minimum: number;
  quizDue: Record<string, string> | null;
  atRisk: number;
};
type Meeting = { id: string; title: string; when: string };
type Student = {
  id: string;
  name: string;
  score: number | null;
  attendance: number | null;
  quiz: number | null;
  assignments: number;
  lectures: number;
  atRisk: boolean;
  grades: Array<{
    id: string;
    title: string;
    text: string;
    maximum: number;
    score: number | null;
    feedback: string | null;
    late: boolean;
    createdAt: string;
    hasAttachment: boolean;
  }>;
  attendanceRows: Array<{ meeting: string; status: string }>;
};
type ClassData = {
  policy: Policy;
  students: Student[];
  meetings: Meeting[];
  leave: Array<{
    meeting: string;
    student: string;
    reason: string;
    proof: string | null;
    decision: string;
  }>;
  assignments: Array<{ id: string; title: string; due: string }>;
  mock: number | null;
  weak: Array<{ topic: string; count: number }>;
};
type BankQuestion = {
  id: string;
  topic: number;
  approved: boolean;
  question: PaperQuestion & {
    accepted: string[];
    explanation: string;
    timestamp: number;
  };
};
type StarRow = {
  id: string;
  name: string;
  total: number;
  weekly: number;
  change: number;
};
type Challenge = {
  id: string;
  title: string;
  target: number;
  ends: string;
  reward: number;
  participants: Array<{ id: string; name: string; progress: number }>;
};
type Audit = {
  id: string;
  kind: string;
  student: string;
  createdAt: string;
  change: Record<string, unknown>;
};

const tabs = [
  "Overview",
  "Attendance",
  "Quizzes",
  "Assignments",
  "Lectures",
  "Question bank",
  "Motivation",
  "Audit",
] as const;
const localToIso = (value: FormDataEntryValue | null) =>
  new Date(String(value)).toISOString();
const field = (form: FormData, name: string) => String(form.get(name) ?? "");
const csvCell = (value: unknown) => {
  const cell = String(value ?? "");
  return (
    '"' +
    (/^[=+\-@\t\r]/.test(cell) ? "'" : "") +
    cell.replaceAll('"', '""') +
    '"'
  );
};

export function TeachingTools({ session }: Props) {
  if (!session) return null;
  return <TeachingView token={session.token} />;
}
function TeachingView({ token }: { token: string }) {
  const [courses, setCourses] = useState<Lesson[]>([]),
    [error, setError] = useState("");
  const [selected, setSelected] = useState("");
  useEffect(() => {
    let active = true;
    api<Lesson[]>("/lessons/owned", undefined, token)
      .then((rows) => {
        if (active) setCourses(rows);
      })
      .catch((error) => {
        if (active) setError(error.message);
      });
    return () => {
      active = false;
    };
  }, [token]);
  const chosen = courses.find(
    (item) => item.id === (selected || courses[0]?.id),
  );
  return (
    <div className="page-stack learn-page">
      <section className="panel page-stack">
        <h2>Class tools</h2>
        <ErrorLine error={error} />
        <label>
          Your published course
          <select
            value={chosen?.id ?? ""}
            onChange={(event) => setSelected(event.currentTarget.value)}
          >
            <option value="">Choose a course</option>
            {courses.map((item) => (
              <option key={item.id} value={item.id}>
                {item.title}
              </option>
            ))}
          </select>
        </label>
      </section>
      {chosen && <ClassTools key={chosen.id} token={token} course={chosen} />}
    </div>
  );
}
function ClassTools({ token, course }: { token: string; course: Lesson }) {
  const [tab, setTab] = useState<(typeof tabs)[number]>("Overview"),
    [search, setSearch] = useState(""),
    [sort, setSort] = useState("name"),
    [risk, setRisk] = useState(false);
  const [meeting, setMeeting] = useState(""),
    [editing, setEditing] = useState<BankQuestion>(),
    [paper, setPaper] = useState(false),
    [feedback, setFeedback] = useState("");
  const actions = useLearningActions(token);
  const base = "/teacher/" + course.id;
  const result = useLearningData<ClassData>(
    token,
    base + "/trackers",
    actions.version,
    30000,
  );
  const bank = useLearningData<BankQuestion[]>(
    token,
    tab === "Question bank" ? base + "/questions" : "",
    actions.version,
  );
  const stars = useLearningData<StarRow[]>(
    token,
    tab === "Motivation" ? base + "/stars" : "",
    actions.version,
  );
  const challenges = useLearningData<Challenge[]>(
    token,
    tab === "Motivation" ? base + "/challenges" : "",
    actions.version,
  );
  const audit = useLearningData<Audit[]>(
    token,
    tab === "Audit" ? base + "/audit" : "",
    actions.version,
  );
  const data = result.data;
  if (!data)
    return (
      <section className="panel">
        <ErrorLine error={result.error} />
        {!result.error && "Loading class trackers…"}
      </section>
    );
  const students = data.students
    .filter(
      (item) =>
        (!risk || item.atRisk) &&
        item.name.toLowerCase().includes(search.toLowerCase()),
    )
    .slice()
    .sort((a, b) =>
      sort === "name"
        ? a.name.localeCompare(b.name)
        : (b[sort as "attendance" | "quiz" | "score"] ?? -1) -
          (a[sort as "attendance" | "quiz" | "score"] ?? -1),
    );
  const meetingId = meeting || data.meetings[0]?.id;
  const submit = (
    event: FormEvent<HTMLFormElement>,
    path: string,
    payload: (form: FormData) => unknown,
    method = "POST",
  ) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void actions.run(async () => {
      const value = await payload(form);
      await learn(token, path, value, method);
      setFeedback("Saved.");
    });
  };
  const attendee = (student: Student) =>
    student.attendanceRows.find((row) => row.meeting === meetingId)?.status ??
    "";
  return (
    <div className="page-stack">
      <section className="panel page-stack">
        <h2>{course.title}</h2>
        <div className="controls learn-controls">
          {tabs.map((item) => (
            <button
              className={"button " + (item === tab ? "primary" : "outline")}
              key={item}
              onClick={() => {
                setTab(item);
                setFeedback("");
              }}
            >
              {item}
            </button>
          ))}
        </div>
        <ErrorLine
          error={actions.error || bank.error || stars.error || audit.error}
        />
        {feedback && <p role="status">{feedback}</p>}
      </section>
      {(["Overview", "Attendance", "Quizzes", "Lectures"] as const).some(
        (item) => item === tab,
      ) && (
        <section className="panel page-stack">
          <h2>Class roster</h2>
          <div className="learn-form">
            <label>
              Search students
              <input
                value={search}
                onChange={(event) => setSearch(event.currentTarget.value)}
              />
            </label>
            <label>
              Sort by
              <select
                value={sort}
                onChange={(event) => setSort(event.currentTarget.value)}
              >
                <option value="name">Name</option>
                <option value="attendance">Attendance</option>
                <option value="quiz">Quiz average</option>
                <option value="score">Progress</option>
              </select>
            </label>
            <label className="learn-checks">
              <input
                type="checkbox"
                checked={risk}
                onChange={(event) => setRisk(event.currentTarget.checked)}
              />{" "}
              At-risk students only
            </label>
            <button
              className="button outline"
              onClick={() =>
                saveDownload(
                  new Blob(
                    [
                      [
                        "Student",
                        "Attendance",
                        "Quiz average",
                        "Assignments",
                        "Lectures",
                        "At risk",
                      ]
                        .map(csvCell)
                        .join(",") +
                        "\n" +
                        students
                          .map((item) =>
                            [
                              item.name,
                              item.attendance,
                              item.quiz,
                              item.assignments,
                              item.lectures,
                              item.atRisk,
                            ]
                              .map(csvCell)
                              .join(","),
                          )
                          .join("\n"),
                    ],
                    { type: "text/csv" },
                  ),
                  "class-trackers.csv",
                )
              }
            >
              Export CSV
            </button>
          </div>
          <div className="learn-table">
            <table>
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Attendance</th>
                  <th>Quiz average</th>
                  <th>Assignments</th>
                  <th>Lectures completed</th>
                  <th>Progress</th>
                  {tab === "Attendance" && <th>Mark attendance</th>}
                </tr>
              </thead>
              <tbody>
                {students.map((student) => (
                  <tr key={student.id}>
                    <th>
                      {student.name}
                      {student.atRisk ? " · At risk" : ""}
                    </th>
                    <td>{student.attendance ?? "—"}%</td>
                    <td>{student.quiz ?? "—"}%</td>
                    <td>{student.assignments}</td>
                    <td>{student.lectures}</td>
                    <td>{student.score ?? "—"}%</td>
                    {tab === "Attendance" && (
                      <td>
                        <select
                          aria-label={"Attendance for " + student.name}
                          value={attendee(student)}
                          disabled={!meetingId || actions.busy}
                          onChange={(event) =>
                            void actions.send(
                              base + "/meetings/" + meetingId + "/mark",
                              {
                                student: student.id,
                                status: event.currentTarget.value,
                              },
                            )
                          }
                        >
                          <option value="" disabled>
                            Unrecorded
                          </option>
                          {["present", "absent", "late", "excused"].map(
                            (value) => (
                              <option key={value}>{value}</option>
                            ),
                          )}
                        </select>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!students.length && <p>No enrolled students match this view.</p>}
          {tab === "Overview" && (
            <form
              className="learn-form"
              onSubmit={(event) =>
                submit(event, base + "/message", (form) => ({
                  student: form.get("student"),
                  message: form.get("message"),
                }))
              }
            >
              <label>
                Send a reminder to
                <select name="student" required>
                  {students.map((item) => (
                    <option value={item.id} key={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Reminder
                <input name="message" maxLength={210} required />
              </label>
              <button
                className="button primary"
                disabled={!students.length || actions.busy}
              >
                Send in-app reminder
              </button>
            </form>
          )}
          {tab === "Quizzes" && (
            <>
              <Metrics
                items={[
                  [
                    "Average mock exam score",
                    data.mock === null ? "—" : data.mock + "%",
                  ],
                ]}
              />
              <h3>Topics to revisit</h3>
              <ul className="learn-list">
                {data.weak.map((item) => (
                  <li key={item.topic}>
                    {item.topic} · {item.count} students below 60%
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}
      {tab === "Attendance" && (
        <section className="panel page-stack">
          <h2>Class sessions and leave requests</h2>
          <form
            className="learn-form"
            onSubmit={(event) =>
              submit(event, base + "/meetings", (form) => ({
                title: form.get("title"),
                when: localToIso(form.get("when")),
                minutes: Number(form.get("minutes")),
              }))
            }
          >
            <label>
              Session title
              <input name="title" required maxLength={120} />
            </label>
            <label>
              Session date and time
              <input type="datetime-local" required name="when" />
            </label>
            <label>
              Session duration (minutes)
              <input
                name="minutes"
                type="number"
                min={5}
                max={480}
                defaultValue={60}
                required
              />
            </label>
            <button className="button primary" disabled={actions.busy}>
              Create attendance session
            </button>
          </form>
          <div className="learn-form">
            <label>
              Session to mark
              <select
                value={meetingId ?? ""}
                onChange={(event) => setMeeting(event.currentTarget.value)}
              >
                <option value="" disabled>
                  Choose a session
                </option>
                {data.meetings.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title} · {dateLabel(item.when)}
                  </option>
                ))}
              </select>
            </label>
            <button
              className="button outline"
              disabled={!meetingId || !students.length || actions.busy}
              onClick={() =>
                void actions.send(base + "/meetings/" + meetingId + "/mark", {
                  all: true,
                })
              }
            >
              Mark all present
            </button>
          </div>
          <ul className="learn-list">
            {data.leave.map((row) => (
              <li key={row.student + row.meeting}>
                <b>
                  {data.students.find((item) => item.id === row.student)?.name}{" "}
                  · {row.decision}
                </b>
                <p>{row.reason}</p>
                {row.proof && (
                  <button
                    className="button outline"
                    onClick={() => downloadPdf(row.proof!, "Leave proof")}
                  >
                    Download proof
                  </button>
                )}
                {row.decision === "pending" && (
                  <div className="controls">
                    <button
                      className="button primary"
                      onClick={() =>
                        void actions.send(
                          base +
                            "/meetings/" +
                            row.meeting +
                            "/leave/" +
                            row.student,
                          { approve: true },
                        )
                      }
                    >
                      Approve leave
                    </button>
                    <button
                      className="button outline"
                      onClick={() =>
                        void actions.send(
                          base +
                            "/meetings/" +
                            row.meeting +
                            "/leave/" +
                            row.student,
                          { approve: false },
                        )
                      }
                    >
                      Reject leave
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      {tab === "Overview" && (
        <section className="panel page-stack">
          <h2>Course rules and syllabus weights</h2>
          <form
            className="learn-form"
            onSubmit={(event) =>
              submit(
                event,
                base + "/policy",
                (form) => ({
                  minimum: Number(form.get("minimum")),
                  atRisk: Number(form.get("risk")),
                  progressWeights: [
                    "Attendance",
                    "Quizzes",
                    "Assignments",
                    "Lectures",
                  ].map((label) => Number(form.get(label))),
                  quizDue: Object.fromEntries(
                    course.segments.map((_, index) => [
                      index,
                      form.get("due" + index)
                        ? localToIso(form.get("due" + index))
                        : null,
                    ]),
                  ),
                  weights: Object.fromEntries(
                    course.segments.map((_, index) => [
                      index,
                      Number(form.get("topic" + index)),
                    ]),
                  ),
                }),
                "PATCH",
              )
            }
          >
            <label>
              Minimum attendance %
              <input
                type="number"
                name="minimum"
                min={0}
                max={100}
                defaultValue={data.policy.minimum}
                required
              />
            </label>
            <label>
              At-risk progress below %
              <input
                type="number"
                name="risk"
                min={0}
                max={100}
                defaultValue={data.policy.atRisk}
                required
              />
            </label>
            {["Attendance", "Quizzes", "Assignments", "Lectures"].map(
              (label, index) => (
                <label key={label}>
                  {label} progress weight
                  <input
                    type="number"
                    name={label}
                    min={0}
                    max={100}
                    defaultValue={data.policy.progressWeights[index]}
                    required
                  />
                </label>
              ),
            )}
            <fieldset className="learn-form learn-wide">
              <legend>Official syllabus weights (0 to exclude)</legend>
              {course.segments.map((item, index) => (
                <label key={index}>
                  {item.title}
                  <input
                    type="number"
                    name={"topic" + index}
                    min={0}
                    max={100}
                    defaultValue={data.policy.weights[index] ?? 1}
                    required
                  />
                </label>
              ))}
            </fieldset>
            <fieldset className="learn-form learn-wide">
              <legend>Quiz deadlines (optional)</legend>
              {course.segments.map((item, index) => (
                <label key={index}>
                  {item.title}
                  <input
                    type="datetime-local"
                    name={"due" + index}
                    defaultValue={
                      data.policy.quizDue?.[index]
                        ? new Date(
                            Date.parse(data.policy.quizDue[index]) -
                              new Date(
                                data.policy.quizDue[index],
                              ).getTimezoneOffset() *
                                60000,
                          )
                            .toISOString()
                            .slice(0, 16)
                        : ""
                    }
                  />
                </label>
              ))}
            </fieldset>
            <button className="button primary" disabled={actions.busy}>
              Save course rules
            </button>
          </form>
        </section>
      )}
      {tab === "Assignments" && (
        <section className="panel page-stack">
          <h2>Assignments and grading</h2>
          <form
            className="learn-form"
            onSubmit={(event) =>
              submit(event, base + "/assignments", async (form) => ({
                title: form.get("title"),
                description: form.get("description"),
                due: localToIso(form.get("due")),
                marks: Number(form.get("marks")),
                allowLate: form.has("late"),
                attachment: await readPdf(form.get("attachment")),
              }))
            }
          >
            <label>
              Assignment title
              <input name="title" maxLength={120} required />
            </label>
            <label>
              Deadline
              <input type="datetime-local" name="due" required />
            </label>
            <label>
              Total marks
              <input
                type="number"
                name="marks"
                min={1}
                max={200}
                required
                defaultValue={20}
              />
            </label>
            <label>
              Instructions PDF
              <input type="file" name="attachment" accept="application/pdf" />
            </label>
            <label className="learn-wide">
              Description
              <textarea name="description" required maxLength={3000} />
            </label>
            <label className="learn-checks">
              <input type="checkbox" name="late" /> Allow late submissions
            </label>
            <button className="button primary" disabled={actions.busy}>
              Create assignment
            </button>
          </form>
          <h3>Published assignments</h3>
          <ul className="learn-list">
            {data.assignments.map((item) => (
              <li key={item.id}>
                {item.title} · Due {dateLabel(item.due)}
              </li>
            ))}
          </ul>
          <h3>Submissions</h3>
          <ul className="learn-list">
            {students.flatMap((student) =>
              student.grades.map((row) => (
                <li key={row.id}>
                  <h4>
                    {student.name} · {row.title}
                  </h4>
                  <p>
                    {dateLabel(row.createdAt)} · {row.late ? "Late" : "On time"}
                  </p>
                  <p>{row.text}</p>
                  {row.hasAttachment && (
                    <button
                      className="button outline"
                      onClick={() =>
                        void actions.run(async () => {
                          const result = await learn<{ pdf: string }>(
                            token,
                            base + "/submissions/" + row.id + "/attachment",
                          );
                          downloadPdf(result.pdf, row.title);
                        })
                      }
                    >
                      Download submission
                    </button>
                  )}
                  <form
                    className="learn-form"
                    onSubmit={(event) =>
                      submit(
                        event,
                        base + "/submissions/" + row.id,
                        (form) => ({
                          score: Number(form.get("score")),
                          feedback: form.get("feedback"),
                        }),
                        "PATCH",
                      )
                    }
                  >
                    <label>
                      Marks out of {row.maximum}
                      <input
                        type="number"
                        name="score"
                        required
                        min={0}
                        max={row.maximum}
                        defaultValue={row.score ?? undefined}
                      />
                    </label>
                    <label>
                      Feedback
                      <textarea
                        name="feedback"
                        maxLength={2000}
                        defaultValue={row.feedback ?? ""}
                      />
                    </label>
                    <button className="button primary" disabled={actions.busy}>
                      Save grade
                    </button>
                  </form>
                </li>
              )),
            )}
          </ul>
        </section>
      )}
      {tab === "Question bank" && (
        <section className="panel page-stack">
          <h2>Question bank and official exams</h2>
          <button className="button outline" onClick={() => setPaper(!paper)}>
            {paper ? "Close official exam form" : "Publish official mock exam"}
          </button>
          {paper && (
            <form
              className="learn-form"
              onSubmit={(event) =>
                submit(event, base + "/official", (form) => ({
                  title: form.get("title"),
                  date: form.get("date"),
                  duration: Number(form.get("duration")),
                  marks: Number(form.get("marks")),
                  preparation: Number(form.get("preparation")) * 60,
                  difficulty: form.get("difficulty"),
                  types: form.getAll("types"),
                }))
              }
            >
              <label>
                Exam title
                <input name="title" required maxLength={120} />
              </label>
              <label>
                Opening date
                <input type="date" name="date" />
              </label>
              <label>
                Duration in minutes
                <input
                  type="number"
                  name="duration"
                  min={5}
                  max={180}
                  defaultValue={30}
                  required
                />
              </label>
              <label>
                Total marks
                <input
                  type="number"
                  name="marks"
                  min={1}
                  max={200}
                  defaultValue={20}
                  required
                />
              </label>
              <label>
                Suggested preparation hours
                <input
                  type="number"
                  name="preparation"
                  min={0}
                  max={500}
                  defaultValue={2}
                  required
                />
              </label>
              <label>
                Difficulty
                <select name="difficulty">
                  {["mixed", "easy", "medium", "hard"].map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </select>
              </label>
              <fieldset className="learn-wide">
                <legend>Question types</legend>
                <div className="learn-checks">
                  {Object.entries(questionNames).map(([key, label]) => (
                    <label key={key}>
                      <input
                        type="checkbox"
                        name="types"
                        value={key}
                        defaultChecked={key === "mcq"}
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </fieldset>
              <button className="button primary" disabled={actions.busy}>
                Publish official exam
              </button>
            </form>
          )}
          <form
            className="learn-form"
            key={editing?.id ?? "new"}
            onSubmit={(event) =>
              submit(
                event,
                base + "/questions" + (editing ? "/" + editing.id : ""),
                (form) => ({
                  topic: Number(form.get("topic")),
                  type: form.get("type"),
                  difficulty: form.get("difficulty"),
                  prompt: form.get("prompt"),
                  explanation: form.get("explanation"),
                  accepted: field(form, "accepted")
                    .split("\n")
                    .map((item) => item.trim())
                    .filter(Boolean),
                  options: field(form, "options")
                    .split("\n")
                    .map((item) => item.trim())
                    .filter(Boolean),
                  marks: Number(form.get("marks")),
                  timestamp: field(form, "timestamp")
                    ? Number(form.get("timestamp"))
                    : undefined,
                  approved: form.has("approved"),
                }),
                editing ? "PATCH" : "POST",
              )
            }
          >
            <label>
              Topic
              <select name="topic" defaultValue={editing?.topic}>
                {course.segments.map((item, index) => (
                  <option value={index} key={index}>
                    {item.title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Question type
              <select name="type" defaultValue={editing?.question.type}>
                {Object.entries(questionNames).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Difficulty
              <select
                name="difficulty"
                defaultValue={editing?.question.difficulty ?? "medium"}
              >
                {["easy", "medium", "hard"].map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
            <label>
              Marks
              <input
                name="marks"
                type="number"
                min={1}
                max={30}
                required
                defaultValue={editing?.question.marks ?? 2}
              />
            </label>
            <label>
              Video timestamp (seconds)
              <input
                name="timestamp"
                type="number"
                min={0}
                defaultValue={editing?.question.timestamp}
              />
            </label>
            <label className="learn-wide">
              Question
              <textarea
                name="prompt"
                required
                maxLength={900}
                defaultValue={editing?.question.prompt}
              />
            </label>
            <label>
              MCQ options (one per line)
              <textarea
                name="options"
                defaultValue={editing?.question.options.join("\n")}
              />
            </label>
            <label>
              Accepted answers (one per line)
              <textarea
                name="accepted"
                required
                defaultValue={editing?.question.accepted.join("\n")}
              />
            </label>
            <label>
              Explanation
              <textarea
                name="explanation"
                required
                maxLength={1400}
                defaultValue={editing?.question.explanation}
              />
            </label>
            <label className="learn-checks">
              <input
                type="checkbox"
                name="approved"
                defaultChecked={editing?.approved}
              />{" "}
              Approve for exam use
            </label>
            <div className="controls">
              <button className="button primary" disabled={actions.busy}>
                {editing ? "Save edited question" : "Add question"}
              </button>
              {editing && (
                <button
                  type="button"
                  className="button outline"
                  onClick={() => setEditing(undefined)}
                >
                  New question
                </button>
              )}
            </div>
          </form>
          <ul className="learn-list">
            {bank.data?.map((row) => (
              <li key={row.id}>
                <b>{row.question.prompt}</b> · {row.question.difficulty} ·{" "}
                {row.question.marks} marks ·{" "}
                {row.approved ? "Approved" : "Draft"}
                <div className="controls">
                  <button
                    className="button outline"
                    onClick={() => setEditing(row)}
                  >
                    Edit
                  </button>
                  <button
                    className="button outline"
                    disabled={actions.busy}
                    onClick={() =>
                      void actions.send(
                        base + "/questions/" + row.id + "/approval",
                        { approved: !row.approved },
                      )
                    }
                  >
                    {row.approved ? "Unapprove" : "Approve question"}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {tab === "Motivation" && (
        <section className="panel page-stack">
          <h2>Class motivation</h2>
          <h3>Class challenges</h3>
          <form
            className="learn-form"
            onSubmit={(event) =>
              submit(event, base + "/challenges", (form) => ({
                title: form.get("title"),
                kind: form.get("kind"),
                target: Number(form.get("target")),
                reward: Number(form.get("reward")),
                ends: localToIso(form.get("ends")),
              }))
            }
          >
            <label>
              Challenge title
              <input name="title" maxLength={120} required />
            </label>
            <label>
              Activity
              <select name="kind">
                <option value="quiz">Pass distinct segment quizzes</option>
                <option value="exam">Complete mock exams</option>
                <option value="assignment">Submit assignments on time</option>
                <option value="attendance">Attend classes</option>
              </select>
            </label>
            <label>
              Target count
              <input
                name="target"
                type="number"
                min={1}
                max={20}
                defaultValue={3}
                required
              />
            </label>
            <label>
              Star reward
              <input
                name="reward"
                type="number"
                min={1}
                max={30}
                defaultValue={10}
                required
              />
            </label>
            <label>
              Deadline
              <input name="ends" type="datetime-local" required />
            </label>
            <button className="button primary" disabled={actions.busy}>
              Create class challenge
            </button>
          </form>
          <ul className="learn-list">
            {challenges.data?.map((item) => (
              <li key={item.id}>
                <b>{item.title}</b> · {item.reward} stars · Due{" "}
                {dateLabel(item.ends)}
                <p>
                  {
                    item.participants.filter(
                      (row) => row.progress >= item.target,
                    ).length
                  }{" "}
                  of {item.participants.length} students completed
                </p>
                <details>
                  <summary>Participation</summary>
                  <ul className="learn-list">
                    {item.participants.map((row) => (
                      <li key={row.id}>
                        {row.name} · {row.progress}/{item.target}
                      </li>
                    ))}
                  </ul>
                </details>
              </li>
            ))}
          </ul>
          <ul className="learn-list">
            {stars.data?.map((item) => (
              <li key={item.id}>
                {item.name} · {item.total} stars · {item.weekly} this week ·{" "}
                {item.change >= 0 ? "+" : ""}
                {item.change} vs prior week
              </li>
            ))}
          </ul>
          <form
            className="learn-form"
            onSubmit={(event) =>
              submit(event, base + "/bonus", (form) => ({
                student: form.get("student"),
                amount: Number(form.get("amount")),
                reason: form.get("reason"),
              }))
            }
          >
            <label>
              Student
              <select name="student" required>
                {students.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Bonus stars
              <input
                name="amount"
                type="number"
                required
                min={1}
                defaultValue={2}
              />
            </label>
            <label>
              Bonus reason
              <input name="reason" required maxLength={100} />
            </label>
            <button
              className="button primary"
              disabled={!students.length || actions.busy}
            >
              Award bonus stars
            </button>
          </form>
        </section>
      )}
      {tab === "Audit" && (
        <section className="panel page-stack">
          <h2>Attendance and grading audit log</h2>
          <ul className="learn-list">
            {audit.data?.map((item) => (
              <li key={item.id}>
                {dateLabel(item.createdAt)} ·{" "}
                {data.students.find((row) => row.id === item.student)?.name ??
                  "Student"}{" "}
                · {item.kind} · {String(item.change.before ?? "—")} →{" "}
                {String(item.change.after ?? "—")}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

import { useEffect, useState } from "react";
import type { Props } from "../../app/page-props";
import { api } from "../../shared/api";
import { ErrorLine, useLearningActions, useLearningData } from "./learning-ui";
import { message } from "./learning.model";
import { NotebookAnswers } from "./MistakeNotebook";
import {
  notebookStatuses,
  type ClassNotebookData,
  type NotebookEntry,
} from "./notebook.model";
import "./notebook.css";

function ClassReport({ token, course }: { token: string; course: string }) {
  const actions = useLearningActions(token);
  const path = "/teaching/" + course + "/notebook";
  const { data, error } = useLearningData<ClassNotebookData>(
    token,
    path,
    actions.version,
  );
  const [student, setStudent] = useState("");
  const individual = useLearningData<NotebookEntry[]>(
    token,
    data?.named && student ? path + "/students/" + student : "",
    actions.version,
  );
  return (
    <div className="page-stack">
      <ErrorLine error={error || actions.error || individual.error} />
      {!data && !error && <p role="status">Loading class mistakes…</p>}
      {data && (
        <>
          <section className="panel page-stack">
            <h2>Class error rates</h2>
            <label className="notebook-checkbox">
              <input
                type="checkbox"
                checked={data.named}
                disabled={actions.busy}
                onChange={(event) => {
                  setStudent("");
                  void actions.send(
                    path,
                    { named: event.target.checked },
                    "PATCH",
                  );
                }}
              />
              Show names and individual notebooks for enrolled students
            </label>
            <p>
              {data.named
                ? "Names are visible to the teacher of this course."
                : "This report shows aggregate counts without names."}
            </p>
            {data.topics.length === 0 && (
              <p>Graded answers will appear here.</p>
            )}
            <ul className="notebook-chart-list">
              {data.topics.map((topic) => (
                <li key={topic.topic}>
                  <label>
                    {topic.title}{" "}
                    <b>{Math.round((topic.wrong / topic.responses) * 100)}%</b>
                    <meter min={0} max={topic.responses} value={topic.wrong} />
                  </label>
                  <small>
                    {topic.wrong} incorrect of {topic.responses} submitted
                    answers
                  </small>
                </li>
              ))}
            </ul>
          </section>
          {data.named && (
            <section className="panel page-stack">
              <h2>Student notebook</h2>
              <label>
                Enrolled student
                <select
                  value={student}
                  onChange={(event) => setStudent(event.target.value)}
                >
                  <option value="">Select a student</option>
                  {data.students.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.name}
                    </option>
                  ))}
                </select>
              </label>
              {student && individual.data?.length === 0 && (
                <p>No saved mistakes in this course.</p>
              )}
              {individual.data?.map((entry) => (
                <details key={entry.id}>
                  <summary>
                    {entry.question.prompt} · {notebookStatuses[entry.status]}
                  </summary>
                  <NotebookAnswers entry={entry} />
                </details>
              ))}
            </section>
          )}
          <section className="panel page-stack">
            <h2>Most commonly missed questions</h2>
            {data.questions.length === 0 && <p>No incorrect answers yet.</p>}
            {data.questions.map((row) => (
              <details key={row.question.topic + ":" + row.question.key}>
                <summary>
                  {row.question.prompt} · {row.wrong} of {row.responses}{" "}
                  incorrect
                </summary>
                <p>
                  {row.affected} {row.affected === 1 ? "student" : "students"}
                  {row.names.length > 0 ? " · " + row.names.join(", ") : ""}
                </p>
                <form
                  key={actions.version}
                  className="page-stack"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const form = new FormData(event.currentTarget);
                    void actions.send(
                      path + "/annotation",
                      {
                        key: row.question.key,
                        topic: row.question.topic,
                        explanation: form.get("explanation"),
                        start: Number(form.get("start")),
                        end:
                          form.get("end") === ""
                            ? null
                            : Number(form.get("end")),
                      },
                      "PATCH",
                    );
                  }}
                >
                  <label>
                    Explanation
                    <textarea
                      name="explanation"
                      required
                      maxLength={3000}
                      defaultValue={row.explanation}
                    />
                  </label>
                  <div className="notebook-filters">
                    <label>
                      Clip start (seconds)
                      <input
                        name="start"
                        type="number"
                        required
                        min={0}
                        defaultValue={row.start}
                      />
                    </label>
                    <label>
                      Clip end (seconds)
                      <input
                        name="end"
                        type="number"
                        min={1}
                        defaultValue={row.end ?? ""}
                      />
                    </label>
                  </div>
                  <button className="button primary" disabled={actions.busy}>
                    Save explanation and clip
                  </button>
                </form>
              </details>
            ))}
          </section>
        </>
      )}
    </div>
  );
}

function ClassCourses({ token }: { token: string }) {
  const [courses, setCourses] = useState<{ id: string; title: string }[]>([]);
  const [course, setCourse] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    void api<{ id: string; title: string }[]>(
      "/lessons/owned",
      undefined,
      token,
    )
      .then((data) => {
        if (live) {
          setCourses(data);
          setCourse(data[0]?.id ?? "");
        }
      })
      .catch((failure) => {
        if (live) setError(message(failure));
      });
    return () => {
      live = false;
    };
  }, [token]);
  return (
    <div className="page-stack">
      <ErrorLine error={error} />
      <section className="panel">
        <label>
          Your published course
          <select
            value={course}
            onChange={(event) => setCourse(event.target.value)}
          >
            {!courses.length && <option value="">No course selected</option>}
            {courses.map((row) => (
              <option key={row.id} value={row.id}>
                {row.title}
              </option>
            ))}
          </select>
        </label>
      </section>
      {course && <ClassReport key={course} token={token} course={course} />}
    </div>
  );
}

export function ClassMistakes({ session }: Props) {
  return session?.role === "teacher" && session.approved ? (
    <ClassCourses key={session.token} token={session.token} />
  ) : (
    <p className="panel">An approved teacher account is required.</p>
  );
}

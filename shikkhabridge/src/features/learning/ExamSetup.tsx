import { useState } from "react";
import type { Props } from "../../app/page-props";
import { Exam as GuestExam } from "../study/Exam";
import { AttemptView } from "./ExamSitting";
import {
  grade,
  learn,
  dateLabel,
  questionNames,
  type Attempt,
  type Syllabus,
  type Settings,
  type Topic,
  type Kind,
} from "./learning.model";
import {
  ErrorLine,
  Metrics,
  TopicTable,
  useLearningActions,
  useLearningData,
} from "./learning-ui";

function Setup({
  token,
  catalog,
  navigate,
}: {
  token: string;
  catalog: Props["catalog"];
  navigate: Props["navigate"];
}) {
  const [course, setCourse] = useState("");
  const [topics, setTopics] = useState<number[] | null>(null);
  const [types, setTypes] = useState<Kind[]>(["mcq"]);
  const [readiness, setReadiness] = useState<Topic[]>();
  const [settings, setSettings] = useState<Settings>();
  const [syllabusText, setSyllabusText] = useState("");
  const [matched, setMatched] = useState<string>();
  const actions = useLearningActions(token);
  const lookup = useLearningData<Syllabus>(
    token,
    course ? "/courses/" + course + "/syllabus" : "",
    actions.version,
  );
  const history = useLearningData<
    Array<{
      id: string;
      course: string;
      marks: number;
      score?: number;
      createdAt: string;
      after: number | null;
    }>
  >(token, "/exams", actions.version);
  const visible = lookup.data?.topics ?? [];
  const selected =
    topics ??
    visible.filter((item) => item.weight > 0).map((item) => item.index);

  const clear = () => {
    setReadiness(undefined);
    setSettings(undefined);
  };
  return (
    <div className="page-stack learn-page">
      <ErrorLine error={actions.error || lookup.error || history.error} />
      <section className="panel page-stack">
        <h2>Set up a mock exam</h2>
        <form
          className="learn-form"
          onSubmit={(event) => {
            event.preventDefault();
            const fields = new FormData(event.currentTarget);
            const setup: Settings = {
              course,
              topics: selected,
              types,
              difficulty: fields.get("difficulty") as Settings["difficulty"],
              duration: Number(fields.get("duration")),
              marks: Number(fields.get("marks")),
              date: String(fields.get("date") || "") || null,
              preparation: Math.round(Number(fields.get("hours")) * 60),
              mode: fields.get("mode") as Settings["mode"],
              untimed: fields.has("untimed"),
              repeat: fields.has("repeat"),
            };
            void actions.run(async () => {
              if (!selected.length || !types.length)
                throw new Error("Choose topics and question types.");
              const result = await learn<{ topics: Topic[] }>(
                token,
                "/readiness",
                setup,
              );
              setSettings(setup);
              setReadiness(result.topics);
            });
          }}
          onChange={clear}
        >
          <label>
            Course
            <select
              required
              value={course}
              onChange={(event) => {
                setCourse(event.currentTarget.value);
                setTopics(null);
                setMatched(undefined);
              }}
            >
              <option value="">Choose a course</option>
              {catalog.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title} · {item.subject}
                </option>
              ))}
            </select>
          </label>
          <label>
            Exam date
            <input type="date" name="date" />
          </label>
          <label>
            Exam duration (minutes)
            <input
              name="duration"
              type="number"
              min={5}
              max={180}
              required
              defaultValue={30}
            />
          </label>
          <label>
            Total marks
            <input
              name="marks"
              type="number"
              min={1}
              max={200}
              required
              defaultValue={20}
            />
          </label>
          <label>
            Total preparation hours
            <input
              name="hours"
              type="number"
              min={0}
              max={500}
              step=".5"
              required
              defaultValue={2}
            />
          </label>
          <label>
            Difficulty
            <select name="difficulty">
              <option value="mixed">Mixed</option>
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
          </label>
          <label>
            Mock exam format
            <select name="mode">
              <option value="full">Full Exam</option>
              <option value="weak">Weak Topics Only</option>
              <option value="quick">Quick Test (10 questions)</option>
            </select>
          </label>
          <fieldset className="learn-wide">
            <legend>Question types</legend>
            <div className="learn-checks">
              {Object.entries(questionNames).map(([key, label]) => (
                <label key={key}>
                  <input
                    type="checkbox"
                    checked={types.includes(key as Kind)}
                    onChange={(event) => {
                      const checked = event.currentTarget.checked;
                      setTypes((current) =>
                        checked
                          ? [...current, key as Kind]
                          : current.filter((item) => item !== key),
                      );
                    }}
                  />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>
          {visible.length > 0 && (
            <fieldset className="learn-wide">
              <legend>Syllabus topics</legend>
              <div className="learn-checks">
                {visible.map((item) => (
                  <label key={item.index}>
                    <input
                      type="checkbox"
                      checked={selected.includes(item.index)}
                      onChange={(event) =>
                        setTopics(
                          event.currentTarget.checked
                            ? [...selected, item.index]
                            : selected.filter((index) => index !== item.index),
                        )
                      }
                    />
                    {item.title}
                  </label>
                ))}
              </div>
              <label>
                Paste a syllabus to match topics
                <textarea
                  value={syllabusText}
                  onChange={(event) =>
                    setSyllabusText(event.currentTarget.value)
                  }
                  maxLength={12000}
                />
              </label>
              <button
                type="button"
                className="button outline"
                disabled={actions.busy || !syllabusText.trim()}
                onClick={() =>
                  void actions.run(async () => {
                    const result = await learn<Syllabus>(
                      token,
                      "/courses/" + course + "/match",
                      { syllabus: syllabusText },
                    );
                    const ids = result.topics
                      .filter((item) => item.matched)
                      .map((item) => item.index);
                    if (ids.length) setTopics(ids);
                    setMatched(
                      ids.length
                        ? ids.length + " matching topics selected."
                        : "No matching course topics found. Select them manually.",
                    );
                    clear();
                  })
                }
              >
                Match syllabus
              </button>
              {matched && <p role="status">{matched}</p>}
            </fieldset>
          )}
          <div className="learn-checks learn-wide">
            <label>
              <input type="checkbox" name="untimed" /> Untimed practice
            </label>
            <label>
              <input type="checkbox" name="repeat" /> Repeat questions from the
              previous exam
            </label>
          </div>
          <button
            className="button primary"
            disabled={
              !course || !selected.length || !types.length || actions.busy
            }
          >
            Estimate Readiness
          </button>
        </form>
      </section>
      {readiness && settings && (
        <section className="panel page-stack">
          <h2>Readiness Dashboard</h2>
          <Metrics
            items={[
              [
                "Overall readiness",
                grade(readiness) === null
                  ? "Unassessed"
                  : grade(readiness) + "%",
              ],
              ["Preparation budget", settings.preparation + " min"],
            ]}
          />
          <TopicTable topics={readiness} />
          <button
            className="button primary"
            disabled={actions.busy}
            onClick={() =>
              void actions.run(async () => {
                const attempt = await learn<Attempt>(token, "/exams", settings);
                navigate("exam", attempt.id);
              })
            }
          >
            {actions.busy ? "Preparing…" : "Generate Mock Exam"}
          </button>
        </section>
      )}
      {!!lookup.data?.official.length && (
        <section className="panel page-stack">
          <h2>Official mock exams</h2>
          {!lookup.data.joined && (
            <button
              className="button outline"
              disabled={actions.busy}
              onClick={() => void actions.send("/courses/" + course + "/join")}
            >
              Join course
            </button>
          )}
          <ul className="learn-list">
            {lookup.data.official.map((item) => (
              <li key={item.id}>
                <b>{item.title}</b> · {item.duration} minutes · {item.marks}{" "}
                marks{item.date && " · Opens " + item.date}
                <button
                  className="button outline"
                  disabled={!lookup.data?.joined || actions.busy}
                  onClick={() =>
                    void actions.run(async () => {
                      const attempt = await learn<Attempt>(
                        token,
                        "/official/" + item.id + "/start",
                        {},
                      );
                      navigate("exam", attempt.id);
                    })
                  }
                >
                  Open official exam
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="panel page-stack">
        <h2>Mock exam history</h2>
        {history.data?.length === 0 && <p>Your mock exams will appear here.</p>}
        <ul className="learn-list">
          {history.data?.map((item) => (
            <li key={item.id}>
              <b>
                {catalog.find((lesson) => lesson.id === item.course)?.title ??
                  "Mock exam"}
              </b>{" "}
              · {dateLabel(item.createdAt)} ·{" "}
              {item.score === undefined
                ? "In progress"
                : item.score + " / " + item.marks}
              {item.after !== null &&
                item.after !== undefined &&
                ` · Readiness ${item.after}%`}
              <button
                className="button outline"
                onClick={() => navigate("exam", item.id)}
              >
                {item.score === undefined ? "Resume exam" : "View results"}
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
export function ExamSimulator(props: Props) {
  if (!props.session)
    return (
      <>
        <section className="panel">
          <p>Sign in as a student for timed mock exams and saved results.</p>
        </section>
        <GuestExam {...props} />
      </>
    );
  if (props.lessonId)
    return (
      <AttemptView
        key={props.lessonId}
        token={props.session.token}
        id={props.lessonId}
        navigate={props.navigate}
      />
    );
  return (
    <Setup
      key={props.session.token}
      token={props.session.token}
      catalog={props.catalog}
      navigate={props.navigate}
    />
  );
}

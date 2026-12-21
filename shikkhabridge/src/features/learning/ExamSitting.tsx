import { useEffect, useRef, useState } from "react";
import type { Props } from "../../app/page-props";
import {
  formatTime,
  grade,
  learn,
  message,
  questionNames,
  videoLink,
  type Attempt,
} from "./learning.model";
import { ErrorLine, Metrics, TopicTable, useLearningData } from "./learning-ui";

type Changes = {
  answers: Record<number, string>;
  flags: Record<number, boolean>;
};
const blank = (): Changes => ({ answers: {}, flags: {} });
function loadChanges(key: string): Changes {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") ?? blank();
  } catch {
    return blank();
  }
}

export function AttemptView({
  token,
  id,
  navigate,
}: {
  token: string;
  id: string;
  navigate: Props["navigate"];
}) {
  const loaded = useLearningData<Attempt>(
    token,
    "/attempts/" + encodeURIComponent(id),
  );
  if (!loaded.data)
    return (
      <section className="panel page-stack">
        <h2>Mock exam</h2>
        <ErrorLine error={loaded.error} />
        {!loaded.error && <p>Loading assessment…</p>}
        <button className="button outline" onClick={() => navigate("exam")}>
          Back to simulator
        </button>
      </section>
    );
  return (
    <Sitting key={id} initial={loaded.data} token={token} navigate={navigate} />
  );
}

function Sitting({
  initial,
  token,
  navigate,
}: {
  initial: Attempt;
  token: string;
  navigate: Props["navigate"];
}) {
  const path = "/attempts/" + encodeURIComponent(initial.id);
  const key = "sb-assessment-draft-" + initial.id;
  const [attempt, setAttempt] = useState(initial);
  const [index, setIndex] = useState(0),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [values, setValues] = useState<Record<number, string>>(() => ({
    ...initial.answers,
    ...(!initial.result ? loadChanges(key).answers : {}),
  }));
  const [flags, setFlags] = useState(
    () =>
      ({
        ...Object.fromEntries(initial.flags.map((flag) => [flag, true])),
        ...(!initial.result ? loadChanges(key).flags : {}),
      }) as Record<number, boolean>,
  );
  const pending = useRef<Changes>(initial.result ? blank() : loadChanges(key));
  const sending = useRef<Promise<void> | undefined>(undefined);
  const closing = useRef(false);
  const lastAuto = useRef(0);
  const skew = useRef(Date.parse(initial.serverTime) - Date.now());
  const [clock, setClock] = useState(Date.now);
  const latest = useRef(attempt);
  latest.current = attempt;
  const seconds = attempt.deadline
    ? Math.max(
        0,
        Math.ceil((Date.parse(attempt.deadline) - clock - skew.current) / 1000),
      )
    : null;

  function flush() {
    if (sending.current) return sending.current;
    async function deliver() {
      if (latest.current.result || latest.current.pausedAt) return;
      const draft = pending.current;
      if (
        !Object.keys(draft.answers).length &&
        !Object.keys(draft.flags).length
      )
        return;
      try {
        if (Object.keys(draft.answers).length)
          await learn(token, path, { answers: draft.answers }, "PATCH");
        for (const [index, flagged] of Object.entries(draft.flags))
          await learn(token, path, { flag: Number(index), flagged }, "PATCH");
        const remaining = {
          answers: { ...pending.current.answers },
          flags: { ...pending.current.flags },
        };
        for (const [index, value] of Object.entries(draft.answers))
          if (remaining.answers[Number(index)] === value)
            delete remaining.answers[Number(index)];
        for (const [index, value] of Object.entries(draft.flags))
          if (remaining.flags[Number(index)] === value)
            delete remaining.flags[Number(index)];
        pending.current = remaining;
        localStorage.setItem(key, JSON.stringify(remaining));
        setError("");
      } catch (error) {
        setError(message(error) + " Unsynced answers stay in this browser.");
      }
    }
    sending.current = deliver().finally(() => {
      sending.current = undefined;
    });
    return sending.current;
  }

  function remember(changes: Changes) {
    pending.current = changes;
    localStorage.setItem(key, JSON.stringify(changes));
  }

  async function submit(automatic = false) {
    if (closing.current || latest.current.result) return;
    closing.current = true;
    setBusy(true);
    try {
      await flush();
      const record = await learn<Attempt>(
        token,
        path + "/submit",
        automatic ? {} : { answers: pending.current.answers },
      );
      setAttempt(record);
      setError("");
      localStorage.removeItem(key);
    } catch (error) {
      setError(message(error));
    } finally {
      closing.current = false;
      setBusy(false);
    }
  }

  useEffect(() => {
    if (attempt.result) {
      localStorage.removeItem(key);
      return;
    }
    const timer = setInterval(() => setClock(Date.now()), 500);
    const saver = setInterval(() => void flush(), 1600);
    const online = () => void flush();
    window.addEventListener("online", online);
    return () => {
      clearInterval(timer);
      clearInterval(saver);
      window.removeEventListener("online", online);
    };
  }, [attempt.result, attempt.pausedAt, path, token]);
  useEffect(() => {
    if (
      seconds === 0 &&
      !attempt.result &&
      Date.now() - lastAuto.current > 5000
    ) {
      lastAuto.current = Date.now();
      void submit(true);
    }
  }, [seconds, attempt.result, clock]);

  function answer(value: string) {
    setValues((items) => ({ ...items, [index]: value }));
    remember({
      ...pending.current,
      answers: { ...pending.current.answers, [index]: value },
    });
  }
  function flag() {
    const flagged = !flags[index];
    setFlags((items) => ({ ...items, [index]: flagged }));
    remember({
      ...pending.current,
      flags: { ...pending.current.flags, [index]: flagged },
    });
  }
  async function pause() {
    setBusy(true);
    try {
      await flush();
      if (!attempt.pausedAt && Object.keys(pending.current.answers).length)
        throw new Error("Reconnect to save answers before pausing.");
      setAttempt(
        await learn<Attempt>(
          token,
          path + (attempt.pausedAt ? "/resume" : "/pause"),
          {},
        ),
      );
    } catch (error) {
      setError(message(error));
    } finally {
      setBusy(false);
    }
  }

  if (attempt.result) {
    const result = attempt.result;
    const breakdown = attempt.settings.topics.map((topic) => {
      const rows = attempt.paper.filter((item) => item.topic === topic);
      return {
        title:
          result.after.find((item) => item.index === topic)?.title ??
          "Topic " + (topic + 1),
        correct: rows.filter((item) => item.outcome === "correct").length,
        wrong: rows.filter((item) => item.outcome === "wrong").length,
        skipped: rows.filter((item) => item.outcome === "skipped").length,
      };
    });
    return (
      <div className="page-stack learn-page">
        <section className="panel page-stack">
          <h2>
            {attempt.kind === "revision"
              ? "Revision result"
              : "Assessment results"}
          </h2>
          <Metrics
            items={[
              ["Score", result.score + " / " + result.marks],
              ["Time taken", formatTime(result.elapsed)],
              [
                "Before readiness",
                grade(attempt.before) === null
                  ? "Unassessed"
                  : grade(attempt.before) + "%",
              ],
              [
                "After readiness",
                grade(result.after) === null
                  ? "Unassessed"
                  : grade(result.after) + "%",
              ],
            ]}
          />
          {attempt.prediction && (
            <p>
              Estimated exam score {attempt.prediction[0]}–
              {attempt.prediction[1]}%. This is an estimate from your recent
              mock exams.
            </p>
          )}
          <ul className="learn-list">
            {breakdown.map((item) => (
              <li key={item.title}>
                <b>{item.title}</b> · {item.correct} correct · {item.wrong}{" "}
                wrong · {item.skipped} skipped
              </li>
            ))}
          </ul>
          <div className="controls">
            <button className="button outline" onClick={() => navigate("exam")}>
              Back to simulator
            </button>
            {attempt.kind === "revision" && (
              <button
                className="button primary"
                onClick={() => navigate("mistakes")}
              >
                Back to Mistake Notebook
              </button>
            )}
          </div>
        </section>
        <section className="panel page-stack">
          <h2>Answer review</h2>
          <ol className="learn-list">
            {attempt.paper.map((question, i) => (
              <li key={i}>
                <b>
                  {i + 1}. {question.prompt}
                </b>
                <p>
                  {question.outcome} · Your answer:{" "}
                  {attempt.answers[i] ?? "Skipped"}
                </p>
                <p>Accepted answer: {question.accepted?.join(" / ")}</p>
                <p>{question.explanation}</p>
                <button
                  className="text-link"
                  onClick={() =>
                    videoLink(
                      navigate,
                      attempt.course,
                      question.topic,
                      question.timestamp,
                    )
                  }
                >
                  Review video at {formatTime(question.timestamp ?? 0)}
                </button>
              </li>
            ))}
          </ol>
        </section>
        <section className="panel page-stack">
          <h2>What to study next</h2>
          <TopicTable
            topics={result.after.slice().sort((a, b) => b.minutes - a.minutes)}
          />
          <button
            className="button outline"
            onClick={() => navigate("planner")}
          >
            Open Study Planner
          </button>
        </section>
      </div>
    );
  }
  const question = attempt.paper[index];
  return (
    <div className="page-stack learn-page">
      <section className="panel page-stack">
        <h2>
          {attempt.kind === "revision"
            ? "Review a missed question"
            : attempt.official
              ? "Official mock exam"
              : "Mock exam"}
        </h2>
        <p>
          {attempt.paper.length} questions · {attempt.settings.marks} marks ·{" "}
          {seconds === null
            ? attempt.pausedAt
              ? "Paused"
              : "Untimed practice"
            : formatTime(seconds) + " remaining"}
        </p>
        <p>
          Answer each question, flag any you want to revisit, and submit when
          ready. For short answers, give the requested term or concise phrase.
        </p>
        <div className="learn-navigator" aria-label="Question navigator">
          {attempt.paper.map((item, i) => (
            <button
              key={i}
              disabled={!!attempt.pausedAt}
              className={"button " + (index === i ? "primary" : "outline")}
              aria-label={
                "Question " +
                (i + 1) +
                (flags[i] ? ", flagged" : "") +
                (values[i] ? ", answered" : ", unanswered")
              }
              onClick={() => setIndex(i)}
            >
              {i + 1}
              {flags[i] ? " ⚑" : values[i] ? " ✓" : ""}
            </button>
          ))}
        </div>
      </section>
      <ErrorLine error={error} />
      {attempt.pausedAt ? (
        <section className="panel">
          <p>Practice paused.</p>
          <button
            className="button primary"
            disabled={busy}
            onClick={() => void pause()}
          >
            Resume practice
          </button>
        </section>
      ) : (
        <section className="panel page-stack" key={index}>
          <div className="panel-heading">
            <h2>{questionNames[question.type]}</h2>
            <span>
              Question {index + 1} of {attempt.paper.length} · {question.marks}{" "}
              marks ·{" "}
              {question.source === "ai"
                ? "AI-generated"
                : question.source === "teacher"
                  ? "Teacher question"
                  : "Lesson question"}
            </span>
          </div>
          <p className="learn-prompt">{question.prompt}</p>
          {question.type === "short" ? (
            <label>
              Your answer
              <input
                maxLength={320}
                value={values[index] ?? ""}
                onChange={(event) => answer(event.currentTarget.value)}
              />
            </label>
          ) : (
            <fieldset className="learn-answers">
              <legend>Choose your answer</legend>
              {question.options.map((option) => (
                <label key={option}>
                  <input
                    type="radio"
                    name={"q-" + index}
                    checked={values[index] === option}
                    onChange={() => answer(option)}
                  />
                  {option}
                </label>
              ))}
            </fieldset>
          )}
          <div className="controls learn-controls">
            <button
              className="button outline"
              disabled={index === 0}
              onClick={() => setIndex(index - 1)}
            >
              Previous
            </button>
            <button
              className="button outline"
              disabled={index === attempt.paper.length - 1}
              onClick={() => setIndex(index + 1)}
            >
              Next
            </button>
            <button className="button outline" onClick={flag}>
              {flags[index] ? "Remove flag" : "Flag for review"}
            </button>
            {attempt.settings.untimed && (
              <button
                className="button outline"
                disabled={busy}
                onClick={() => void pause()}
              >
                Pause practice
              </button>
            )}
            <button
              className="button primary"
              disabled={busy}
              onClick={() => void submit()}
            >
              Submit exam
            </button>
          </div>
        </section>
      )}
    </div>
  );
}

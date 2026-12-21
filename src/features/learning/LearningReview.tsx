import { useState } from "react";
import type { Props } from "../../app/page-props";
import { Mistakes } from "../study/Mistakes";
import { WeakTopics } from "../study/WeakTopics";
import {
  dateLabel,
  formatTime,
  learn,
  readinessLabel,
  videoLink,
  type Attempt,
  type CourseRow,
  type Topic,
} from "./learning.model";
import { ErrorLine, useLearningActions, useLearningData } from "./learning-ui";

type Weak = Topic & {
  course: string;
  courseTitle: string;
  subject: string;
  start: number;
  end: number | null;
  reason: string;
  tip?: string;
};
type Mistake = {
  attempt: string;
  index: number;
  answer: string | null;
  question: {
    prompt: string;
    topic: number;
    accepted: string[];
    explanation: string;
    timestamp: number;
  };
};
type Detail = {
  row: Weak;
  mistakes: Mistake[];
  notes: Array<{ id: string; title: string }>;
};

function TopicDetail({
  token,
  detail,
  navigate,
}: {
  token: string;
  detail: string;
  navigate: Props["navigate"];
}) {
  const [id, topic] = detail.split("~");
  const result = useLearningData<Detail | null>(
    token,
    "/courses/" + id + "/weak/" + topic,
  );
  const data = result.data;
  if (!data)
    return (
      <section className="panel">
        <ErrorLine error={result.error} />
        <p>{data === null ? "Topic not found." : "Loading topic…"}</p>
        <button className="button outline" onClick={() => navigate("weak")}>
          Back to weak topics
        </button>
      </section>
    );
  return (
    <section className="panel page-stack">
      <button className="text-link" onClick={() => navigate("weak")}>
        Back to weak topics
      </button>
      <h2>{data.row.title}</h2>
      <p>
        {data.row.courseTitle} · {readinessLabel(data.row.score)}{" "}
        {data.row.score === null ? "" : "· " + data.row.score + "%"}
      </p>
      <p>{data.row.reason}</p>
      {data.row.tip && <p>{data.row.tip}</p>}
      <h3>Score history</h3>
      <ul className="learn-list">
        {data.row.samples.map((item, index) => (
          <li key={index}>
            {dateLabel(item.date)} · {item.percent}%
          </li>
        ))}
      </ul>
      <h3>Missed questions</h3>
      <ul className="learn-list">
        {data.mistakes.map((item) => (
          <li key={item.attempt + item.index}>{item.question.prompt}</li>
        ))}
      </ul>
      <button className="button outline" onClick={() => navigate("mistakes")}>
        Open Mistake Notebook
      </button>
      <h3>Recommended video</h3>
      <button
        className="button primary"
        onClick={() => videoLink(navigate, id, data.row.index, data.row.start)}
      >
        Watch {formatTime(data.row.start)}
        {data.row.end !== null ? "–" + formatTime(data.row.end) : ""}
      </button>
      <h3>Related notes</h3>
      {data.notes.length ? (
        <ul className="learn-list">
          {data.notes.map((note) => (
            <li key={note.id}>
              <button
                className="text-link"
                onClick={() => navigate("trade", note.id)}
              >
                {note.title}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <button className="text-link" onClick={() => navigate("notes")}>
          Browse notes marketplace
        </button>
      )}
    </section>
  );
}

export function Recommended({
  token,
  navigate,
  compact = false,
}: {
  token: string;
  navigate: Props["navigate"];
  compact?: boolean;
}) {
  const result = useLearningData<Weak[]>(token, "/weak");
  const ranked = result.data ?? [];
  const selected = compact
    ? ranked
        .filter((item) => item.score !== null && item.score < 80)
        .slice(0, 3)
    : ranked;
  if (compact && !selected.length) return null;
  return (
    <section className="panel page-stack">
      <h2>{compact ? "Recommended for You" : "Topic mastery"}</h2>
      <ErrorLine error={result.error} />
      {result.data && selected.length === 0 && (
        <p>Complete a lesson quiz or mock exam to see topic recommendations.</p>
      )}
      <ul className="learn-list">
        {selected.map((item) => (
          <li key={item.course + item.index}>
            <b>{item.title}</b>
            <p>
              {item.courseTitle} ·{" "}
              {item.score === null
                ? "Unassessed"
                : item.score +
                  "% · " +
                  (item.score < 60
                    ? "Weak"
                    : item.score < 80
                      ? "Improving"
                      : "Strong")}
              {item.score !== null &&
                " · " + (item.trend > 4 ? "↑" : item.trend < -4 ? "↓" : "→")}
            </p>
            <p>{item.reason}</p>
            <button
              className="text-link"
              onClick={() => navigate("weak", item.course + "~" + item.index)}
            >
              View topic recommendations
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function LearningWeak(props: Props) {
  if (!props.session) return <WeakTopics {...props} />;
  return props.lessonId ? (
    <TopicDetail
      token={props.session.token}
      detail={props.lessonId}
      navigate={props.navigate}
    />
  ) : (
    <Recommended token={props.session.token} navigate={props.navigate} />
  );
}
function VerifiedMistakes({
  token,
  navigate,
}: {
  token: string;
  navigate: Props["navigate"];
}) {
  const [selected, setSelected] = useState("");
  const courses = useLearningData<CourseRow[]>(token, "/courses");
  const id = selected || courses.data?.[0]?.id;
  const mistakes = useLearningData<Mistake[]>(
    token,
    id ? "/courses/" + id + "/mistakes" : "",
  );
  const actions = useLearningActions(token);
  return (
    <section className="panel page-stack">
      <h2>Verified mistakes</h2>
      <ErrorLine error={actions.error || mistakes.error} />
      {courses.data?.length ? (
        <label>
          Course
          <select
            value={id}
            onChange={(event) => setSelected(event.currentTarget.value)}
          >
            {courses.data.map((item) => (
              <option key={item.id} value={item.id}>
                {item.title}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <p>Missed questions from graded work will appear here.</p>
      )}
      <ul className="learn-list">
        {mistakes.data?.map((item) => (
          <li key={item.attempt + item.index}>
            <h3>{item.question.prompt}</h3>
            <p>Your answer {item.answer}</p>
            <p>Accepted answer {item.question.accepted.join(" / ")}</p>
            <p>{item.question.explanation}</p>
            <div className="controls">
              <button
                className="button outline"
                onClick={() =>
                  videoLink(
                    navigate,
                    id!,
                    item.question.topic,
                    item.question.timestamp,
                  )
                }
              >
                Review video
              </button>
              <button
                className="button primary"
                disabled={actions.busy}
                onClick={() =>
                  void actions.run(async () => {
                    const attempt = await learn<Attempt>(
                      token,
                      "/courses/" + id + "/mistakes/revise",
                      { attempt: item.attempt, index: item.index },
                    );
                    navigate("exam", attempt.id);
                  })
                }
              >
                Practice again
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
export function LearningMistakes(props: Props) {
  return props.session ? (
    <div className="page-stack">
      <VerifiedMistakes token={props.session.token} navigate={props.navigate} />
      <details className="panel">
        <summary>Earlier quiz mistakes</summary>
        <Mistakes {...props} />
      </details>
    </div>
  ) : (
    <Mistakes {...props} />
  );
}

import { useState } from "react";
import { ErrorLine } from "./learning-ui";
import { learn, message } from "./learning.model";
import type { NotebookEntry } from "./notebook.model";

export function NotebookRevision({
  token,
  queue,
  target,
  onChange,
  close,
}: {
  token: string;
  queue: NotebookEntry[];
  target: number;
  onChange: (entry: NotebookEntry) => void;
  close: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [response, setResponse] = useState<{
    correct: boolean;
    entry: NotebookEntry;
  }>();
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState("");
  const [request, setRequest] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const current = queue[index];
  if (!current)
    return (
      <section className="panel page-stack">
        <h2>Revision complete</h2>
        <p>
          You reviewed {queue.length} question{queue.length === 1 ? "" : "s"}.
        </p>
        <button className="button primary" onClick={close}>
          Return to Mistake Notebook
        </button>
      </section>
    );

  const question = current.question;
  async function checkAnswer() {
    setBusy(true);
    setError("");
    try {
      const graded = await learn<{ correct: boolean; entry: NotebookEntry }>(
        token,
        "/notebook/" + current.id + "/revise",
        { answer, request },
      );
      setResponse(graded);
      onChange(graded.entry);
    } catch (failure) {
      setError(message(failure));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel page-stack">
      <button className="text-link" onClick={close} disabled={busy}>
        Exit revision
      </button>
      <h2>
        Revision question {index + 1} of {queue.length}
      </h2>
      <ErrorLine error={error} />
      <form
        className="page-stack"
        onSubmit={(event) => {
          event.preventDefault();
          if (!busy && !response && answer.trim()) void checkAnswer();
        }}
      >
        <fieldset
          className="quiz-question"
          disabled={busy || Boolean(response)}
        >
          <legend>{question.prompt}</legend>
          {question.type === "short" ? (
            <label>
              Your answer
              <input
                value={answer}
                maxLength={320}
                onChange={(event) => setAnswer(event.target.value)}
                required
              />
            </label>
          ) : (
            question.options.map((option) => (
              <label key={option}>
                <input
                  type="radio"
                  name="revision-answer"
                  checked={answer === option}
                  onChange={() => setAnswer(option)}
                />{" "}
                {option}
              </label>
            ))
          )}
        </fieldset>
        {!response && (
          <button className="button primary" disabled={busy || !answer.trim()}>
            {busy ? "Checking…" : "Check answer"}
          </button>
        )}
      </form>
      {response && (
        <>
          <div role="status" className="notebook-feedback">
            <b>{response.correct ? "Correct" : "Try this concept again"}</b>
            <p>
              Correct answer: {response.entry.question.accepted.join(" / ")}
            </p>
            <p>{response.entry.question.explanation}</p>
            <p>
              {response.entry.status === "mastered"
                ? "Mastered"
                : response.entry.streak +
                  " of " +
                  target +
                  " consecutive correct answers"}
            </p>
          </div>
          <button
            className="button primary"
            onClick={() => {
              setAnswer("");
              setResponse(undefined);
              setRequest(crypto.randomUUID());
              setIndex(index + 1);
            }}
          >
            {index + 1 === queue.length ? "Finish revision" : "Next question"}
          </button>
        </>
      )}
    </section>
  );
}

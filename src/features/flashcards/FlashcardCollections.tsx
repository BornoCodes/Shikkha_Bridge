import { useId, useState } from "react";
import type { Lesson } from "../lessons/lesson.model";
import { CollectionProgress, CollectionStudy } from "./CollectionStudy";
import { useCollections } from "./useCollections";
import "./flashcards.css";

export function FlashcardCollections({
  token,
  lessons,
}: {
  token: string;
  lessons: Lesson[];
}) {
  const workspace = useCollections(token);
  const { collections, active, preview, busy, error } = workspace;
  const [lessonId, setLessonId] = useState("");
  const [segment, setSegment] = useState("");
  const [title, setTitle] = useState("");
  const [count, setCount] = useState(5);
  const source = lessons.find((lesson) => lesson.id === lessonId);
  const formId = useId();

  const submit = () => {
    if (source)
      void workspace.generate({
        title,
        lessonId,
        segment: segment ? Number(segment) : null,
        count,
      });
  };

  return (
    <div className="page-stack flashcard-page">
      {error && (
        <p className="flashcard-error" role="alert">
          {error}
        </p>
      )}
      {active ? (
        <CollectionStudy
          key={active.id}
          collection={active}
          busy={busy}
          close={workspace.close}
          rename={(title) => void workspace.rename(title)}
          remove={() => void workspace.remove()}
          revise={(id, status) => void workspace.revise(id, status)}
        />
      ) : (
        <>
          <section className="panel page-stack">
            <h2>Generate Flashcards</h2>
            <form
              id={formId}
              className="flashcard-form"
              onSubmit={(event) => {
                event.preventDefault();
                submit();
              }}
            >
              <label>
                Course lesson
                <select
                  required
                  value={lessonId}
                  disabled={Boolean(busy)}
                  onChange={(event) => {
                    setLessonId(event.currentTarget.value);
                    setSegment("");
                    workspace.clearPreview();
                  }}
                >
                  <option value="">Choose a lesson</option>
                  {lessons.map((lesson) => (
                    <option key={lesson.id} value={lesson.id}>
                      {lesson.subject} · {lesson.title}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Source material
                <select
                  value={segment}
                  disabled={!source || Boolean(busy)}
                  onChange={(event) => {
                    setSegment(event.currentTarget.value);
                    workspace.clearPreview();
                  }}
                >
                  <option value="">Whole lesson</option>
                  {source?.segments.map((item, index) => (
                    <option key={index} value={index}>
                      Segment {index + 1} · {item.title}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Collection title
                <input
                  required
                  maxLength={120}
                  value={title}
                  disabled={Boolean(busy)}
                  onChange={(event) => {
                    setTitle(event.currentTarget.value);
                    workspace.clearPreview();
                  }}
                />
              </label>
              <label>
                Number of flashcards
                <select
                  value={count}
                  disabled={Boolean(busy)}
                  onChange={(event) => {
                    setCount(Number(event.currentTarget.value));
                    workspace.clearPreview();
                  }}
                >
                  {[5, 10, 15, 20].map((size) => (
                    <option key={size}>{size}</option>
                  ))}
                </select>
              </label>
              <button
                className="button primary"
                disabled={!source || !title.trim() || Boolean(busy)}
              >
                {busy === "generate"
                  ? "Generating…"
                  : error && !preview
                    ? "Try generating again"
                    : "Generate Flashcards"}
              </button>
            </form>
          </section>
          {preview && (
            <section
              className="panel page-stack"
              aria-label="Flashcard preview"
            >
              <h2>Preview {preview.title}</h2>
              <ol className="flashcard-preview">
                {preview.cards.map((card) => (
                  <li key={card.id}>
                    <strong>{card.front}</strong>
                    <p>{card.back}</p>
                  </li>
                ))}
              </ol>
              <div className="controls flashcard-controls">
                <button
                  className="button primary"
                  disabled={Boolean(busy)}
                  onClick={() => void workspace.save()}
                >
                  Save collection
                </button>
                <button
                  className="button outline"
                  type="submit"
                  form={formId}
                  disabled={Boolean(busy)}
                >
                  Regenerate cards
                </button>
              </div>
            </section>
          )}
          <section className="panel page-stack">
            <h2>Saved collections</h2>
            {!collections && !error && (
              <p role="status">Loading collections…</p>
            )}
            {!collections && error && (
              <button
                className="button outline"
                disabled={Boolean(busy)}
                onClick={() => void workspace.reload()}
              >
                Retry loading collections
              </button>
            )}
            {collections?.length === 0 && (
              <p>Saved collections will appear here.</p>
            )}
            {!!collections?.length && (
              <div className="flashcard-grid">
                {collections.map((item) => (
                  <article className="flashcard-tile" key={item.id}>
                    <h3>{item.title}</h3>
                    <p>
                      {item.course} · {item.lessonTitle}
                      {item.segmentTitle && " · " + item.segmentTitle}
                    </p>
                    <CollectionProgress {...item} />
                    <button
                      className="button outline"
                      disabled={Boolean(busy)}
                      onClick={() => void workspace.open(item.id)}
                    >
                      Study collection
                    </button>
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

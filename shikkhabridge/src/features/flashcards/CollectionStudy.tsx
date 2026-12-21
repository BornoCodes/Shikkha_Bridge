import { useState } from "react";
import {
  type Collection,
  type CollectionSummary,
  type RevisionStatus,
  shuffled,
  summarize,
} from "./flashcards.model";

export function CollectionProgress({
  total,
  known,
  review,
}: Pick<CollectionSummary, "total" | "known" | "review">) {
  return (
    <div className="flashcard-progress">
      <progress
        max={total || 1}
        value={known}
        aria-label="Cards marked I Know This"
      />
      <p>
        {total} cards · {known} known · {review} to review ·{" "}
        {total - known - review} unreviewed
      </p>
    </div>
  );
}

export function CollectionStudy({
  collection,
  busy,
  close,
  rename,
  remove,
  revise,
}: {
  collection: Collection;
  busy: string;
  close: () => void;
  rename: (title: string) => void;
  remove: () => void;
  revise: (id: string, status: Exclude<RevisionStatus, "unreviewed">) => void;
}) {
  const [order, setOrder] = useState(() =>
    collection.cards.map((card) => card.id),
  );
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState("");
  const [reviewOnly, setReviewOnly] = useState(false);
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const byId = new Map(collection.cards.map((card) => [card.id, card]));
  const visible = order.filter(
    (id) => !reviewOnly || byId.get(id)?.status === "review",
  );
  const position = Math.max(0, Math.min(index, visible.length - 1));
  const card = byId.get(visible[position]);
  const flipped = card?.id === revealed;
  const state =
    card?.status === "known"
      ? "I Know This"
      : card?.status === "review"
        ? "Need to Review"
        : "Unreviewed";

  function move(next: number) {
    setIndex(next);
    setRevealed("");
  }

  function setRevision(status: Exclude<RevisionStatus, "unreviewed">) {
    if (!card) return;
    revise(card.id, status);
  }

  return (
    <section className="panel page-stack flashcard-study">
      <div className="controls flashcard-controls">
        <button
          type="button"
          className="button outline"
          disabled={Boolean(busy)}
          onClick={close}
        >
          Back to collections
        </button>
        <button
          type="button"
          className="button outline"
          disabled={Boolean(busy)}
          onClick={() => {
            setEditing(!editing);
            setConfirmDelete(false);
          }}
        >
          Rename
        </button>
        <button
          type="button"
          className="button outline"
          disabled={Boolean(busy)}
          onClick={() => {
            setConfirmDelete(!confirmDelete);
            setEditing(false);
          }}
        >
          Delete collection
        </button>
      </div>
      <h2>{collection.title}</h2>
      <p>
        {collection.course} · {collection.lessonTitle}
        {collection.segmentTitle && " · " + collection.segmentTitle}
      </p>
      {editing && (
        <form
          className="controls"
          key={collection.title}
          onSubmit={(event) => {
            event.preventDefault();
            rename(String(new FormData(event.currentTarget).get("title")));
          }}
        >
          <label>
            New collection title
            <input
              name="title"
              required
              maxLength={120}
              defaultValue={collection.title}
            />
          </label>
          <button className="button primary" disabled={Boolean(busy)}>
            Save title
          </button>
        </form>
      )}
      {confirmDelete && (
        <div className="page-stack">
          <p>Delete this collection and its revision progress?</p>
          <div className="controls">
            <button
              className="button primary"
              disabled={Boolean(busy)}
              onClick={remove}
            >
              Confirm delete
            </button>
            <button
              className="button outline"
              disabled={Boolean(busy)}
              onClick={() => setConfirmDelete(false)}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
      <CollectionProgress {...summarize(collection)} />
      <div className="controls flashcard-controls">
        <label className="flashcard-filter">
          <input
            type="checkbox"
            checked={reviewOnly}
            onChange={(event) => {
              setReviewOnly(event.currentTarget.checked);
              move(0);
            }}
          />{" "}
          Need to Review only
        </label>
        <button
          className="button outline"
          disabled={visible.length < 2}
          onClick={() => {
            let next = shuffled(order);
            const nextVisible = reviewOnly
              ? next.filter((id) => byId.get(id)?.status === "review")
              : next;
            if (nextVisible.every((id, item) => id === visible[item])) {
              const firstIndex = next.indexOf(nextVisible[0]);
              const lastIndex = next.indexOf(
                nextVisible[nextVisible.length - 1],
              );
              next = [...next];
              [next[firstIndex], next[lastIndex]] = [
                next[lastIndex],
                next[firstIndex],
              ];
            }
            setOrder(next);
            move(0);
          }}
        >
          Shuffle
        </button>
        <button
          className="button outline"
          disabled={!visible.length}
          onClick={() => move(0)}
        >
          Restart
        </button>
      </div>
      {card ? (
        <>
          <div className="flashcard-meta">
            <p aria-live="polite">
              Card {position + 1} of {visible.length}
            </p>
            <p>{state}</p>
          </div>
          <button
            type="button"
            className="flashcard-face"
            onClick={() => setRevealed(flipped ? "" : card.id)}
          >
            <span>{flipped ? "Answer" : "Question"}</span>
            <strong>{flipped ? card.back : card.front}</strong>
          </button>
          <div className="controls flashcard-controls">
            <button
              className="button outline"
              disabled={position === 0}
              onClick={() => move(position - 1)}
            >
              Previous
            </button>
            <button
              className="button primary"
              aria-pressed={flipped}
              onClick={() => setRevealed(flipped ? "" : card.id)}
            >
              Flip Card
            </button>
            <button
              className="button outline"
              disabled={position === visible.length - 1}
              onClick={() => move(position + 1)}
            >
              Next
            </button>
          </div>
          {flipped && (
            <div className="controls flashcard-controls">
              <button
                className="button primary"
                aria-pressed={card.status === "known"}
                disabled={Boolean(busy)}
                onClick={() => setRevision("known")}
              >
                I Know This
              </button>
              <button
                className="button outline"
                aria-pressed={card.status === "review"}
                disabled={Boolean(busy)}
                onClick={() => setRevision("review")}
              >
                Need to Review
              </button>
            </div>
          )}
        </>
      ) : (
        <p>No cards are marked Need to Review.</p>
      )}
    </section>
  );
}

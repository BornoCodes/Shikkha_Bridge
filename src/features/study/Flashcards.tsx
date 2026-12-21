import { useFlashcardsController } from "./useFlashcardsController";
import { ArrowRight, RotateCw } from "lucide-react";
import { FlashcardCollections } from "../flashcards/FlashcardCollections";
import type { Props } from "../../app/page-props";

export function Flashcards({ state, catalog, session }: Props) {
  return (
    <div className="page-stack">
      {session?.role === "student" ? (
        <FlashcardCollections
          key={session.token}
          token={session.token}
          lessons={catalog}
        />
      ) : (
        <section className="panel">
          <h2>AI flashcards</h2>
          <p>
            Sign in as a student to generate and save flashcard collections.
          </p>
        </section>
      )}
      <details className="panel">
        <summary className="text-link cursor-pointer">
          Review missed quiz questions
        </summary>
        <MissedQuestionCards state={state} catalog={catalog} />
      </details>
    </div>
  );
}

function MissedQuestionCards({
  state,
  catalog,
}: Pick<Props, "state" | "catalog">) {
  const { errors, index, setIndex, flipped, setFlipped, card } =
    useFlashcardsController({ state, catalog });
  if (!card)
    return (
      <div className="panel">
        Miss a quiz question to add its correct answer to your flashcards.
      </div>
    );
  return (
    <section className="panel page-stack">
      <p>
        Card {(index % errors.length) + 1} of {errors.length}
      </p>
      <h2>{card.prompt}</h2>
      {flipped && (
        <p>
          {card.options[card.correct]} · {card.explanation}
        </p>
      )}
      <div className="controls">
        <button className="button primary" onClick={() => setFlipped(!flipped)}>
          <RotateCw size={15} /> {flipped ? "Hide answer" : "Show answer"}
        </button>
        <button
          className="button outline"
          onClick={() => {
            setIndex(index + 1);
            setFlipped(false);
          }}
        >
          Next card <ArrowRight size={15} />
        </button>
      </div>
    </section>
  );
}

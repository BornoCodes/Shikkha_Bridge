import type { Props } from "../../app/page-props";

export function WeakTopics({ catalog, state, navigate }: Props) {
  return (
    <div className="page-stack">
      <p>
        Lessons with an average of one correct answer out of four or lower
        appear here.
      </p>
      {catalog
        .filter((item) => {
          const scores = state.attempts.filter((a) => a.lesson === item.id);
          return (
            scores.length &&
            scores.reduce((sum, a) => sum + a.score, 0) / scores.length <= 1
          );
        })
        .map((item) => (
          <article className="panel" key={item.id}>
            <h2>{item.title}</h2>
            <p>{item.subject}</p>
            <div className="controls">
              <button
                className="button primary"
                onClick={() => navigate("lessons", item.id)}
              >
                Review video
              </button>
              <button
                className="button outline"
                onClick={() => navigate("notes")}
              >
                Find study notes
              </button>
            </div>
          </article>
        ))}
      {!catalog.some((item) => {
        const scores = state.attempts.filter((a) => a.lesson === item.id);
        return (
          scores.length &&
          scores.reduce((sum, a) => sum + a.score, 0) / scores.length <= 1
        );
      }) && <div className="panel">No weak topics have been detected yet.</div>}
    </div>
  );
}

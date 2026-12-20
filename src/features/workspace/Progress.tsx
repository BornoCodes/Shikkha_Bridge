import { Sprout, TreePine } from "lucide-react";
import type { Props } from "../../app/page-props";
import { done } from "./workspace.model";

export function Progress({ page, state, catalog }: Props) {
  const stars = state.attempts.reduce((sum, item) => sum + item.score, 0);
  return page === "forest" ? (
    <section className="panel page-stack">
      <h2>Your study forest</h2>
      <p>
        Each completed quiz plants a sapling. Earn four points on a quiz to grow
        a full tree.
      </p>
      <div className="forest-plot">
        {state.attempts.map((a) =>
          a.score === 4 ? (
            <TreePine size={56} key={a.lesson + a.segment} />
          ) : (
            <Sprout size={39} key={a.lesson + a.segment} />
          ),
        )}
        {!state.attempts.length && (
          <p>Finish a quiz to plant your first sapling.</p>
        )}
      </div>
    </section>
  ) : (
    <div className="page-stack">
      <div className="page-grid">
        {[
          ["Stars earned", stars],
          ["Quizzes completed", state.attempts.length],
          ["Assignments submitted", Object.keys(state.submissions).length],
          [
            "Lectures completed",
            catalog.filter((item) => done(state, item)).length,
          ],
          ["Attendance days", state.attendance.length],
        ].map(([label, value]) => (
          <article className="panel" key={label}>
            <p>{label}</p>
            <h2>{value}</h2>
          </article>
        ))}
      </div>
      <div className="panel">
        <h2>Attendance</h2>
        <p>
          {state.attendance.length
            ? state.attendance.join(", ")
            : "Attendance is recorded when you complete a segment."}
        </p>
      </div>
    </div>
  );
}

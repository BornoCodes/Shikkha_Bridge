import { useAssignmentsController } from "./useAssignmentsController";
import { Download, LockKeyhole } from "lucide-react";
import { downloadDoc } from "../../shared/download-doc";
import type { Props } from "../../app/page-props";
import { assignmentFor } from "../lessons/study-materials.model";
import { done } from "../workspace/workspace.model";

export function Assignments({
  catalog,
  state,
  change,
  notice,
  session,
}: Props) {
  const { submitAssignment, prepare, generating } = useAssignmentsController({
    change,
    notice,
    session,
  });
  return (
    <div className="page-stack">
      <p>Complete all segment quizzes in a lesson to unlock its assignment.</p>
      {catalog.map((item) => {
        const prompts =
          state.assignmentDrafts?.[item.id] ??
          (!session || state.submissions[item.id]
            ? assignmentFor(item)
            : undefined);
        return (
          <article className="panel" key={item.id}>
            <h2>{item.title}</h2>
            {done(state, item) && prompts ? (
              <>
                <ol className="content-list">
                  {prompts.map((prompt) => (
                    <li key={prompt}>{prompt}</li>
                  ))}
                </ol>
                <button
                  className="button outline"
                  onClick={() =>
                    downloadDoc(item.title + " assignment", prompts)
                  }
                >
                  <Download size={15} /> Download assignment
                </button>
                <form
                  className="form-stack"
                  onSubmit={(e) => submitAssignment(e, item)}
                >
                  <label>
                    Your response
                    <textarea
                      name="response"
                      required
                      defaultValue={state.submissions[item.id]}
                    />
                  </label>
                  <button className="button primary">
                    {state.submissions[item.id]
                      ? "Update submission"
                      : "Submit assignment"}
                  </button>
                </form>
              </>
            ) : done(state, item) ? (
              <button
                type="button"
                className="button primary"
                disabled={
                  Boolean(generating) ||
                  item.segments.some(
                    (segment) => segment.youtubeId && !segment.transcript,
                  )
                }
                onClick={() => prepare(item)}
              >
                {generating === item.id ? "Generating…" : "Generate assignment"}
              </button>
            ) : (
              <p>
                <LockKeyhole size={14} className="inline" /> Complete the lesson
                to unlock.
              </p>
            )}
          </article>
        );
      })}
    </div>
  );
}

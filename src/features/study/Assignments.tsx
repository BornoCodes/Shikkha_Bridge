import { useAssignmentsController } from "./useAssignmentsController";
import { Download, LockKeyhole } from "lucide-react";
import { downloadDoc } from "../../shared/download-doc";
import type { Props } from "../../app/page-props";
import { assignmentFor } from "../lessons/study-materials.model";
import { done } from "../workspace/workspace.model";

export function Assignments({ catalog, state, change, notice }: Props) {
  const { submitAssignment } = useAssignmentsController({
    change,
    notice,
  });
  return (
    <div className="page-stack">
      <p>Complete all segment quizzes in a lesson to unlock its assignment.</p>
      {catalog.map((item) => (
        <article className="panel" key={item.id}>
          <h2>{item.title}</h2>
          {done(state, item) ? (
            <>
              <ol className="content-list">
                {(state.assignmentDrafts?.[item.id] || assignmentFor(item)).map(
                  (prompt) => (
                    <li key={prompt}>{prompt}</li>
                  ),
                )}
              </ol>
              <button
                className="button outline"
                onClick={() =>
                  downloadDoc(
                    item.title + " assignment",
                    state.assignmentDrafts?.[item.id] || assignmentFor(item),
                  )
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
          ) : (
            <p>
              <LockKeyhole size={14} className="inline" /> Complete the lesson
              to unlock.
            </p>
          )}
        </article>
      ))}
    </div>
  );
}

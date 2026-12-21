import { useFeedbackController } from "./useFeedbackController";
import type { Props } from "../../app/page-props";

export function Feedback({ catalog, state, change, notice }: Props) {
  const { submitFeedback } = useFeedbackController({
    change,
    notice,
  });
  return (
    <div className="panel">
      <h2>Tutor feedback</h2>
      <p>Share feedback after completing at least one segment with a tutor.</p>
      <form className="form-stack" onSubmit={submitFeedback}>
        <label>
          Tutor
          <select name="teacher" required defaultValue="">
            <option value="" disabled>
              Select an eligible tutor
            </option>
            {catalog
              .filter((item) =>
                state.attempts.some((a) => a.lesson === item.id),
              )
              .map((item) => item.teacher)
              .filter((name, i, names) => names.indexOf(name) === i)
              .map((name) => (
                <option key={name}>{name}</option>
              ))}
          </select>
        </label>
        <label>
          Feedback
          <textarea name="message" required maxLength={2000} />
        </label>
        <label className="controls">
          <input type="checkbox" name="anonymous" defaultChecked /> Submit
          anonymously
        </label>
        <button className="button primary">Submit feedback</button>
      </form>
    </div>
  );
}

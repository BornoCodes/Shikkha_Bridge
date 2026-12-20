import { useExamController } from "./useExamController";
import { Download } from "lucide-react";
import { downloadDoc } from "../../shared/download-doc";
import type { Props } from "../../app/page-props";

export function Exam({ state, session, catalog, notice }: Props) {
  const { result, loading, generateExam } = useExamController({
    state,
    session,
    catalog,
    notice,
  });
  return (
    <div className="page-stack">
      <section className="panel">
        <h2>Create a practice exam</h2>
        <p>
          Combine your syllabus, study time, and quiz performance to practice
          the topics that need attention.
        </p>
        <form className="form-stack" onSubmit={generateExam}>
          <label>
            Syllabus topics
            <textarea
              name="syllabus"
              required
              maxLength={4000}
              placeholder="Enter topics on separate lines"
            />
          </label>
          <label>
            Preparation time in minutes
            <input
              name="minutes"
              type="number"
              min="5"
              max="180"
              defaultValue="30"
              required
            />
          </label>
          <button className="button primary" disabled={loading}>
            {loading ? "Generating…" : "Generate practice exam"}
          </button>
        </form>
      </section>
      {!!result.length && (
        <section className="panel">
          <h2>Practice exam</h2>
          <ol className="content-list">
            {result.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ol>
          <button
            className="button outline"
            onClick={() => downloadDoc("Practice exam", result)}
          >
            <Download size={15} /> Download DOCX
          </button>
        </section>
      )}
    </div>
  );
}

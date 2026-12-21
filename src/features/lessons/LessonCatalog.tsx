import { useLessonCatalogController } from "./useLessonCatalogController";
import { Flag, Play } from "lucide-react";
import type { Props } from "../../app/page-props";

export function LessonCatalog({
  catalog,
  navigate,
  session,
  change,
  notice,
}: Props) {
  const { reportLesson } = useLessonCatalogController({
    session,
    change,
    notice,
  });
  return (
    <div className="page-stack">
      <p>
        Work through teacher-led segments and unlock the next one by submitting
        each quiz.
      </p>
      <div className="page-grid">
        {catalog.map((item) => (
          <article className="panel" key={item.id}>
            <p className="subject">{item.subject.toUpperCase()}</p>
            <h2>{item.title}</h2>
            <p>
              {item.teacher} · {item.segments.length} segments · {item.minutes}{" "}
              min
            </p>
            <div className="controls">
              <button
                className="button primary"
                onClick={() => navigate("lessons", item.id)}
              >
                <Play size={15} /> Open lesson
              </button>
              {(!session ||
                item.segments.every(
                  (segment) => !segment.video?.startsWith("/lesson-media/"),
                )) && (
                <button
                  className="icon-btn"
                  aria-label="Report lesson"
                  onClick={() => reportLesson(item)}
                >
                  <Flag size={15} />
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

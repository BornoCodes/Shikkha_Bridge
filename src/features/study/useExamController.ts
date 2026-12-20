import { useState, type FormEvent } from "react";
import { api } from "../../shared/api";
import { field } from "../../shared/forms";
import type { Props } from "../../app/page-props";

export function useExamController({
  state,
  session,
  catalog,
  notice,
}: Pick<Props, "state" | "session" | "catalog" | "notice">) {
  const [result, setResult] = useState<string[]>([]),
    [loading, setLoading] = useState(false);
  const generateExam = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget),
      minutes = Number(data.get("minutes")),
      syllabus = field(data, "syllabus");
    if (!syllabus) return;
    const performance = catalog.map((lesson) => {
      const attempts = state.attempts.filter((a) => a.lesson === lesson.id);
      return {
        topic: lesson.title,
        score: attempts.length
          ? attempts.reduce((sum, a) => sum + a.score, 0) / attempts.length
          : null,
      };
    });
    setLoading(true);
    try {
      if (session)
        setResult(
          await api<string[]>(
            "/study/exam",
            { transcript: syllabus, minutes, performance },
            session.token,
          ),
        );
      else {
        const avg = state.attempts.length
          ? Math.round(
              (state.attempts.reduce((sum, a) => sum + a.score, 0) /
                (state.attempts.length * 4)) *
                100,
            )
          : null;
        const topics = syllabus
          .split(/[,;\n]+/)
          .map((t) => t.trim())
          .filter(Boolean)
          .sort(
            (a, b) =>
              (performance.find(
                (p) => p.topic.toLowerCase() === a.toLowerCase(),
              )?.score ?? 4) -
              (performance.find(
                (p) => p.topic.toLowerCase() === b.toLowerCase(),
              )?.score ?? 4),
          );
        setResult([
          "Suggested time: " +
            minutes +
            " minutes. " +
            (avg === null
              ? "Complete a quiz to estimate readiness."
              : "Readiness based on quizzes: " + avg + "%."),
          ...topics
            .slice(0, Math.max(1, Math.floor(minutes / 5)))
            .map((topic, i) =>
              i % 2
                ? "Apply " + topic + " to a worked example. Explain your steps."
                : "Explain the central principle of " +
                  topic +
                  " and support it with an example.",
            ),
        ]);
      }
    } catch {
      notice("Exam generation failed.");
    } finally {
      setLoading(false);
    }
  };

  return { result, loading, generateExam };
}

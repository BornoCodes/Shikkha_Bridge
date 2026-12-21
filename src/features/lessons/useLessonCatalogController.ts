import { api } from "../../shared/api";
import type { Props } from "../../app/page-props";
import type { Lesson } from "./lesson.model";

export function useLessonCatalogController({
  session,
  change,
  notice,
}: Pick<Props, "session" | "change" | "notice">) {
  const reportLesson = async (item: Lesson) => {
    try {
      if (session) await api("/lesson/report", { id: item.id }, session.token);
      else
        change((s) => ({
          ...s,
          flags: [...s.flags, { kind: "lessons", id: item.id }],
        }));
      notice(session ? "Lesson reported." : "Demo report saved.");
    } catch (error) {
      notice(String(error));
    }
  };

  return { reportLesson };
}

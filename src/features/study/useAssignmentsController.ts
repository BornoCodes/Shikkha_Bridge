import { type FormEvent } from "react";
import { field } from "../../shared/forms";
import type { Props } from "../../app/page-props";
import type { Lesson } from "../lessons/lesson.model";

export function useAssignmentsController({
  change,
  notice,
}: Pick<Props, "change" | "notice">) {
  const submitAssignment = (e: FormEvent<HTMLFormElement>, item: Lesson) => {
    e.preventDefault();
    const answer = field(new FormData(e.currentTarget), "response");
    if (answer) {
      change((s) => ({
        ...s,
        submissions: { ...s.submissions, [item.id]: answer },
      }));
      notice("Assignment submitted.");
    }
  };

  return { submitAssignment };
}

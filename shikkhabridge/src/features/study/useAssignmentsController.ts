import { useState, type FormEvent } from "react";
import { field } from "../../shared/forms";
import type { Props } from "../../app/page-props";
import type { Lesson } from "../lessons/lesson.model";
import { generateAssignment } from "../lessons/study-materials.model";

export function useAssignmentsController({
  change,
  notice,
  session,
}: Pick<Props, "change" | "notice" | "session">) {
  const [generating, setGenerating] = useState("");

  const prepare = async (lesson: Lesson) => {
    if (!session || generating) return;
    setGenerating(lesson.id);
    try {
      const prompts = await generateAssignment(lesson, session.token);
      change((s) => ({
        ...s,
        assignmentDrafts: { ...s.assignmentDrafts, [lesson.id]: prompts },
      }));
    } catch (error) {
      notice(
        error instanceof Error
          ? error.message
          : "Could not generate the assignment.",
      );
    } finally {
      setGenerating("");
    }
  };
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

  return { submitAssignment, prepare, generating };
}

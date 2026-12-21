import { type FormEvent } from "react";
import { field } from "../../shared/forms";
import type { Props } from "../../app/page-props";

export function useFeedbackController({
  change,
  notice,
}: Pick<Props, "change" | "notice">) {
  const submitFeedback = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const message = field(data, "message");
    if (!message) return;
    change((s) => ({
      ...s,
      feedback: [
        ...s.feedback,
        {
          teacher: field(data, "teacher"),
          message,
          anonymous: data.has("anonymous"),
        },
      ],
    }));
    e.currentTarget.reset();
    notice("Feedback saved.");
  };

  return { submitFeedback };
}

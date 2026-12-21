import { useState, type FormEvent } from "react";
import { field } from "../../shared/forms";
import type { Props } from "../../app/page-props";
import type { Lesson } from "../lessons/lesson.model";
import { done, segmentComplete, type State } from "./workspace.model";

export function usePlannerController({
  state,
  change,
  catalog,
  notice,
}: Pick<Props, "state" | "change" | "catalog" | "notice">) {
  const [budget, setBudget] = useState(30);
  const strength = (item: Lesson) => {
    const attempts = state.attempts.filter((a) => a.lesson === item.id);
    return attempts.length
      ? attempts.reduce((sum, a) => sum + a.score, 0) / attempts.length
      : 4;
  };
  const pending = catalog
    .filter((item) => !done(state, item))
    .sort((a, b) => strength(a) - strength(b) || a.minutes - b.minutes);
  const blockMinutes = (item: Lesson) =>
    Math.max(1, Math.ceil(item.minutes / item.segments.length));
  const nextSteps = pending.flatMap((item) =>
    item.segments.flatMap((segment, i) =>
      segmentComplete(state, item, i)
        ? []
        : [
            {
              lesson: item,
              title: segment.title,
              index: i,
              minutes: blockMinutes(item),
            },
          ],
    ),
  );
  const suggested = nextSteps.filter(
    (_, i) =>
      nextSteps
        .slice(0, i + 1)
        .reduce((total, step) => total + step.minutes, 0) <= budget,
  );
  const schedule = [...state.schedule].sort((a, b) =>
    a.date.localeCompare(b.date),
  );
  const addActivity = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget),
      title = field(data, "title"),
      date = field(data, "date");
    if (!title || !date) return;
    change((s) => ({
      ...s,
      schedule: [...s.schedule, { title, date }],
    }));
    e.currentTarget.reset();
    notice("Added to your calendar.");
  };

  const removeActivity = (item: State["schedule"][number]) =>
    change((s) => ({
      ...s,
      schedule: s.schedule.filter((keep) => keep !== item),
    }));

  return {
    budget,
    setBudget,
    pending,
    suggested,
    schedule,
    addActivity,
    removeActivity,
  };
}

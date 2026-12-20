import type { Lesson } from "../lessons/lesson.model";
import { dates } from "../../app/demo-data";
import type { State } from "./workspace.model";

export function dashboardMetrics(
  state: State,
  catalog: Lesson[],
  signedIn: boolean,
) {
  const weekStart = new Date();
  weekStart.setHours(0, 0, 0, 0);
  weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
  const weeklyAttempts = signedIn
    ? state.attempts.filter(
        (attempt) =>
          Date.parse(attempt.completedAt ?? "") >= weekStart.getTime(),
      )
    : state.attempts;
  const weeklyCompletions = new Set(
    weeklyAttempts.map((attempt) => attempt.lesson + ":" + attempt.segment),
  );
  for (const [segment, date] of Object.entries(state.videoCompletions ?? {})) {
    if (!signedIn || Date.parse(date) >= weekStart.getTime())
      weeklyCompletions.add(segment);
  }
  const dashboardProgress = Math.min(
    100,
    Math.round(
      (weeklyCompletions.size /
        Math.max(
          1,
          catalog.reduce((sum, item) => sum + item.segments.length, 0),
        )) *
        100,
    ),
  );
  const score = weeklyAttempts.reduce((sum, a) => sum + a.score, 0);
  const days = new Set(state.attendance);
  const cursor = new Date();
  const dateKey = () => cursor.toLocaleDateString("en-CA");
  if (!days.has(dateKey())) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (days.has(dateKey())) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  if (!signedIn && weeklyCompletions.size > 0) streak = Math.max(1, streak);
  const agenda = signedIn
    ? state.schedule
        .filter((item) => new Date(item.date).getTime() >= Date.now())
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((item) => ({
          day: new Date(item.date).getDate().toString(),
          month: new Intl.DateTimeFormat("en", { month: "short" })
            .format(new Date(item.date))
            .toUpperCase(),
          title: item.title,
          detail: new Date(item.date).toLocaleTimeString("en", {
            hour: "numeric",
            minute: "2-digit",
          }),
          color: "mint",
          route: "checklist",
        }))
        .slice(0, 3)
    : dates;
  return { dashboardProgress, score, streak, agenda, weeklyCompletions };
}

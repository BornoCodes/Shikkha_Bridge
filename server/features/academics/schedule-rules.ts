import { BadRequestException, ConflictException } from "@nestjs/common";
import { str } from "../../shared/fields";
import {
  addDays,
  clock,
  dayKey,
  MINUTE,
  today,
  timeZone,
  wallTime,
  weekday,
} from "./academic-time";
import {
  StudyGoal,
  StudyPreferences,
  StudySession,
  studyGoals,
} from "./academics.model";

export type Input = Record<string, unknown>;
export type ProposedSession = Pick<
  StudySession,
  "subject" | "topic" | "date" | "startsAt" | "minutes" | "timezone"
>;
type Interval = Pick<StudySession, "startsAt" | "minutes">;

export function bounded(value: unknown, low: number, high: number) {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= low &&
    value <= high
  );
}

export function option<T extends string>(
  value: unknown,
  choices: readonly T[],
  message: string,
): T {
  if (!choices.includes(value as T)) throw new BadRequestException(message);
  return value as T;
}

function strings(value: unknown, maximum: number) {
  if (!Array.isArray(value) || value.length > maximum)
    throw new BadRequestException("Choose up to " + maximum + " subjects.");
  return [...new Set(value.map((item) => str(item, 120)))];
}

export function readPreferences(value: unknown): StudyPreferences {
  if (!value || typeof value !== "object")
    throw new BadRequestException("Enter study preferences.");
  const input = value as Input;
  const subjects = strings(input.subjects, 16),
    difficult = strings(input.difficult, 16);
  if (
    !subjects.length ||
    difficult.some((subject) => !subjects.includes(subject))
  )
    throw new BadRequestException(
      "Choose subjects and mark difficulty only for selected subjects.",
    );
  const goal = option(input.goal, studyGoals, "Choose a study goal.");
  if (
    !Array.isArray(input.days) ||
    !input.days.length ||
    input.days.length > 7 ||
    input.days.some((day) => !bounded(day, 0, 6))
  )
    throw new BadRequestException("Choose at least one available day.");
  if (!bounded(input.minutes, 15, 240))
    throw new BadRequestException(
      "Daily duration must be between 15 and 240 minutes.",
    );
  const start = clock(input.start);
  const [hour, minute] = start.split(":").map(Number);
  if (hour * 60 + minute + (input.minutes as number) > 1440)
    throw new BadRequestException("Choose a study time that ends by midnight.");
  return {
    subjects,
    difficult,
    goal,
    days: [...new Set(input.days as number[])].sort((a, b) => a - b),
    start,
    minutes: input.minutes as number,
    examDate: input.examDate ? dayKey(input.examDate) : null,
    timezone: timeZone(input.timezone),
  };
}

export function readWeek(
  value: unknown,
  zone: string,
  now: Date,
  forGeneration: boolean,
) {
  const start = dayKey(value);
  const current = today(zone, now);
  if (
    weekday(start) !== 0 ||
    start < addDays(current, forGeneration ? -6 : -730) ||
    start > addDays(current, 364)
  )
    throw new BadRequestException(
      "Choose a Monday in the available date range.",
    );
  return start;
}

export function overlaps(startsAt: Date, minutes: number, block: Interval) {
  return (
    startsAt.getTime() < block.startsAt.getTime() + block.minutes * MINUTE &&
    block.startsAt.getTime() < startsAt.getTime() + minutes * MINUTE
  );
}

const topics: Record<StudyGoal, string> = {
  exam: "Exam practice",
  weak: "Work through difficult concepts",
  lessons: "Complete a lesson and practice",
  revision: "Review key concepts",
};

export function makeSchedule(
  preferences: StudyPreferences,
  week: string,
  variant: number,
  occupied: Interval[],
  now: Date,
) {
  const {
    subjects,
    difficult,
    days,
    goal,
    start,
    minutes,
    examDate,
    timezone,
  } = preferences;
  if (examDate && examDate < today(timezone, now))
    throw new BadRequestException("Choose a current or future exam date.");
  const weighted = subjects.map((subject, index) => ({
    subject,
    priority: difficult.includes(subject) ? 2 : 1,
    score: 0,
    order:
      (index - (variant % subjects.length) + subjects.length) % subjects.length,
  }));
  const quota = weighted.reduce((total, item) => total + item.priority, 0);
  const slots: ProposedSession[] = [];
  const localToday = today(timezone, now);
  const activeDays = days.filter((offset) => {
    const date = addDays(week, offset);
    return date >= localToday && (!examDate || date <= examDate);
  }).length;
  const slotCount = Math.min(
    Math.floor(minutes / 15),
    Math.max(
      Math.ceil(minutes / 50),
      Math.ceil(subjects.length / Math.max(1, activeDays)),
    ),
  );
  const size = Math.floor(minutes / slotCount);
  const extra = minutes % slotCount;
  let nextSlot = 0;
  const covered = new Set<string>();
  for (let offset = 0; offset < 7; offset++) {
    const date = addDays(week, offset);
    if (
      !days.includes(offset) ||
      date < localToday ||
      (examDate && date > examDate)
    )
      continue;
    const window = wallTime(date, start, timezone).getTime();
    const ends = window + minutes * MINUTE;
    let cursor = Math.max(window, Math.ceil(now.getTime() / MINUTE) * MINUTE);
    for (let index = 0; index < slotCount; index++) {
      const length = size + Number(index < extra);
      let startsAt = new Date(cursor);
      while (
        cursor + length * MINUTE <= ends &&
        occupied.some((block) => overlaps(startsAt, length, block))
      ) {
        cursor += 5 * MINUTE;
        startsAt = new Date(cursor);
      }
      if (cursor + length * MINUTE > ends) break;
      for (const item of weighted) item.score += item.priority;
      const candidates =
        covered.size < subjects.length
          ? weighted.filter((item) => !covered.has(item.subject))
          : weighted;
      const subject = candidates.reduce((first, item) =>
        item.score > first.score ||
        (item.score === first.score && item.order < first.order)
          ? item
          : first,
      );
      subject.score -= quota;
      covered.add(subject.subject);
      const review =
        goal === "exam" &&
        (nextSlot % 3 === 0 || (examDate && date >= addDays(examDate, -1)));
      const topic = review ? "Revision and practice questions" : topics[goal];
      slots.push({
        subject: subject.subject,
        topic,
        date,
        startsAt,
        minutes: length,
        timezone,
      });
      nextSlot++;
      cursor += length * MINUTE;
    }
  }
  if (!slots.length)
    throw new ConflictException(
      "No study sessions fit this week. Choose a later time, different days, or another week.",
    );
  // Rotate the first practice activity even when the number of possible orderings is small.
  if (variant % 2) {
    slots[0].topic =
      goal === "exam"
        ? "Revision and a timed practice set"
        : goal === "weak"
          ? "Practice problems and review corrections"
          : goal === "lessons"
            ? "Watch a lesson and check understanding"
            : "Recall key ideas and review mistakes";
  }
  return slots;
}

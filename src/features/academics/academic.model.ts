import { api } from "../../shared/api";

export const weekDays = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];
export const goals = {
  exam: "Exam preparation",
  weak: "Improve a weak subject",
  lessons: "Complete lessons",
  revision: "General revision",
} as const;
export const taskTypes = {
  homework: "Homework",
  assignment: "Assignment",
  project: "Project",
  quiz: "Quiz",
  exam: "Exam",
  other: "Other",
} as const;
export const taskStatuses = {
  "not-started": "Not Started",
  ongoing: "Ongoing",
  complete: "Complete",
} as const;
export const sessionStatuses = {
  scheduled: "Scheduled",
  ongoing: "Ongoing",
  completed: "Completed",
  skipped: "Skipped",
} as const;

export type Preferences = {
  subjects: string[];
  difficult: string[];
  days: number[];
  goal: keyof typeof goals;
  start: string;
  minutes: number;
  examDate: string | null;
  timezone: string;
};

export type Slot = {
  subject: string;
  topic: string;
  date: string;
  startsAt: string;
  minutes: number;
  timezone: string;
};
export type StudySession = Slot & {
  id: string;
  status: keyof typeof sessionStatuses;
};
export type PlanInfo = {
  id: string;
  version: number;
  preferences: Preferences;
};
export type PlanWeek = {
  plan: PlanInfo | null;
  sessions: StudySession[];
  week: string;
  today: string;
  currentWeek: string;
  timezone: string;
};
export type Preview = {
  week: string;
  preferences: Preferences;
  sessions: Slot[];
  at: string;
  planId: string | null;
  variant: number;
  version: number;
};

export type Task = {
  id: string;
  title: string;
  subject: string;
  type: keyof typeof taskTypes;
  status: keyof typeof taskStatuses;
  dueDate: string;
  dueTime: string;
  timezone: string;
  dueAt: string;
  description: string;
};

export type Reminder = {
  id: string;
  stage: number;
  readAt: string | null;
  dueAt: string;
  timezone: string;
  title: string;
  subject: string;
  taskId: string;
};
export type Notifications = { unread: number; reminders: Reminder[] };

export const academicApi = <T>(
  token: string,
  path: string,
  body?: unknown,
  method?: string,
) => api<T>("/academics" + path, body, token, method);

export const localZone = () =>
  Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

export function addDays(date: string, count: number) {
  const day = new Date(date + "T12:00:00Z");
  day.setUTCDate(day.getUTCDate() + count);
  return day.toISOString().slice(0, 10);
}

export function localDate(date: Date, timezone = localZone()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      timeZone: timezone,
    })
      .formatToParts(date)
      .map((part) => [part.type, part.value]),
  );
  return parts.year + "-" + parts.month + "-" + parts.day;
}

export function timeAndDate(value: string, timezone = localZone()) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: timezone,
  }).format(new Date(value));
}

export function clockAt(value: string, timezone: string) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: timezone,
  }).formatToParts(new Date(value));
  return parts
    .filter((part) => part.type === "hour" || part.type === "minute")
    .map((part) => part.value)
    .join(":");
}

export function shortDate(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(value + "T12:00:00Z"));
}

export function hours(minutes: number) {
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(
    minutes / 60,
  );
}

export function relativeDeadline(timestamp: string, now: number) {
  const delta = new Date(timestamp).getTime() - now;
  if (Math.abs(delta) < 60000) return delta < 0 ? "Overdue" : "Due now";
  const absolute = Math.abs(delta);
  const unit =
    absolute >= 86400000 ? "day" : absolute >= 3600000 ? "hour" : "minute";
  const size = unit === "day" ? 86400000 : unit === "hour" ? 3600000 : 60000;
  return new Intl.RelativeTimeFormat(undefined, { numeric: "always" }).format(
    Math.sign(delta) * Math.ceil(absolute / size),
    unit,
  );
}

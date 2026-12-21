import { api } from "../../shared/api";
export type Kind = "mcq" | "short" | "boolean";
export type Difficulty = "easy" | "medium" | "hard" | "mixed";
export type Settings = {
  course: string;
  topics: number[];
  difficulty: Difficulty;
  types: Kind[];
  date: string | null;
  duration: number;
  marks: number;
  preparation: number;
  mode: "full" | "weak" | "quick";
  repeat: boolean;
  untimed: boolean;
};
export type Topic = {
  index: number;
  title: string;
  score: number | null;
  confidence: string;
  trend: number;
  attempts: number;
  errors: number;
  minutes: number;
  weight: number;
  samples: { date: string; percent: number }[];
};
export type PaperQuestion = {
  index: number;
  type: Kind;
  topic: number;
  prompt: string;
  options: string[];
  marks: number;
  difficulty: string;
  source: string;
  accepted?: string[];
  explanation?: string;
  timestamp?: number;
  outcome?: "correct" | "wrong" | "skipped";
};
export type Attempt = {
  id: string;
  course: string;
  topic: number | null;
  official: string | null;
  kind: "exam" | "quiz" | "revision";
  settings: Settings;
  answers: Record<number, string>;
  flags: number[];
  deadline: string | null;
  pausedAt: string | null;
  resultAt: string | null;
  result: {
    score: number;
    marks: number;
    elapsed: number;
    outcomes: string[];
    after: Topic[];
  } | null;
  before: Topic[];
  paper: PaperQuestion[];
  serverTime: string;
  prediction: number[] | null;
};
export type Syllabus = {
  joined: boolean;
  topics: { index: number; title: string; weight: number; matched: boolean }[];
  official: {
    id: string;
    title: string;
    marks: number;
    duration: number;
    date: string | null;
  }[];
};
export type CourseRow = { id: string; title: string; subject: string };
export const questionNames = {
  mcq: "Multiple choice",
  short: "Short answer",
  boolean: "True or false",
};
export const learn = <T>(
  token: string | undefined,
  path: string,
  body?: unknown,
  method?: string,
) => api<T>("/learning" + path, body, token, method);
export const message = (error: unknown) =>
  error instanceof Error ? error.message : "The request failed. Try again.";
export const grade = (topics: Topic[]) => {
  const assessed = topics.filter((item) => item.score !== null);
  return assessed.length
    ? Math.round(
        assessed.reduce((sum, item) => sum + item.score! * item.weight, 0) /
          assessed.reduce((sum, item) => sum + item.weight, 0),
      )
    : null;
};
export const readinessLabel = (score: number | null) =>
  score === null
    ? "Unassessed"
    : score < 60
      ? "Weak"
      : score < 80
        ? "Moderate"
        : "Strong";
export const dateLabel = (value: string) => new Date(value).toLocaleString();
export function videoLink(
  navigate: (page: string, id?: string) => void,
  course: string,
  topic: number,
  time?: number,
  end?: number,
) {
  navigate(
    "lessons",
    course + "?segment=" + topic + (time === undefined ? "" : "&time=" + time) +
      (end === undefined ? "" : "&end=" + end),
  );
}
export function formatTime(seconds: number) {
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}

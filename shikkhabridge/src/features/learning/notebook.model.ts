import type { Kind } from "./learning.model";

export const notebookStatuses = {
  new: "New",
  reviewing: "Reviewing",
  mastered: "Mastered",
};
export type NotebookStatus = keyof typeof notebookStatuses;
export type NotebookQuestion = {
  topic: number;
  key: string;
  prompt: string;
  type: Kind;
  options: string[];
  accepted: string[];
  explanation: string;
  timestamp: number;
};
export type NotebookEntry = {
  id: string;
  course: string;
  subject: string;
  topic: number;
  courseTitle: string;
  topicTitle: string;
  question: NotebookQuestion;
  answer: string;
  firstWrong: string;
  lastWrong: string;
  end: number | null;
  wrongCount: number;
  streak: number;
  status: NotebookStatus;
  note?: string;
  bookmarked?: boolean;
  videoAvailable: boolean;
};
export type NotebookData = {
  entries: NotebookEntry[];
  history: {
    entry: string;
    at: string;
    outcome: "correct" | "wrong";
    kind: string;
  }[];
  masteryTarget: number;
};
export type ClassNotebookData = {
  named: boolean;
  students: { id: string; name: string }[];
  questions: {
    question: NotebookQuestion;
    responses: number;
    wrong: number;
    affected: number;
    names: string[];
    explanation: string;
    start: number;
    end: number | null;
  }[];
  topics: { topic: number; title: string; wrong: number; responses: number }[];
};

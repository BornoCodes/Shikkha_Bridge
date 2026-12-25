import type { Lesson, Attempt } from "../lessons/lesson.model";
import type { Note } from "../marketplace/marketplace.model";

export type State = {
  summaries?: Record<string, string[]>;
  assignmentDrafts?: Record<string, string[]>;
  attempts: Attempt[];
  attemptHistory?: Attempt[];
  notes: Note[];
  votes: Record<string, number>;
  auctions: string[];
  bids: Record<string, number>;
  paidNotes?: Record<
    string,
    { transactionId: string; method: string; paidAt: number }
  >;
  comments: Record<string, string[]>;
  schedule: { title: string; date: string }[];
  flags: { kind: "notes" | "lessons"; id: string }[];
  watched: string[];
  videoCompletions?: Record<string, string>;
  removed: string[];
  submissions: Record<string, string>;
  bookings: { teacher: string; slot: string }[];
  feedback: { teacher: string; message: string; anonymous: boolean }[];
  custom: Lesson[];
  attendance: string[];
};
export function segmentComplete(state: State, lesson: Lesson, index: number) {
  return (
    Boolean(state.videoCompletions?.[lesson.id + ":" + index]) ||
    state.attempts.some(
      (attempt) => attempt.lesson === lesson.id && attempt.segment === index,
    )
  );
}
export const done = (state: State, lesson: Lesson) =>
  lesson.segments.every((_, i) => segmentComplete(state, lesson, i));

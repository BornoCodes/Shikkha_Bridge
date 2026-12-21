import type { Attempt, Lesson } from "../features/lessons/lesson.model";
import type { Note } from "../features/marketplace/marketplace.model";
import type { State } from "../features/workspace/workspace.model";

import { bundledLessons } from "../../server/shared/bundled-lessons";

export const lessons: Lesson[] = bundledLessons;

export const seedNotes: Note[] = [
  {
    id: "study-equations",
    title: "Linear equations worked examples",
    subject: "Mathematics",
    author: "Rafi Ahmed",
    body: "Isolate the variable using inverse operations. Example: 3x + 2 = 14 → 3x = 12 → x = 4.",
    requests: 9,
  },
  {
    id: "study-photosynthesis",
    title: "Photosynthesis revision sheet",
    subject: "Science",
    author: "Nusrat Jahan",
    body: "Reactants are carbon dioxide and water. Products are glucose and oxygen. Light energy powers this change.",
    requests: 12,
  },
  {
    id: "study-writing",
    title: "Building a persuasive paragraph",
    subject: "English",
    author: "Kabir Hasan",
    body: "Start with a clear claim, add supporting evidence, and explain how the evidence supports your claim.",
    requests: 4,
  },
];
export const dates = [
  {
    day: "24",
    month: "FEB",
    title: "Linear Equations Quiz",
    detail: "Mathematics · 10:00 AM",
    color: "peach",
    route: "lessons",
  },
  {
    day: "26",
    month: "FEB",
    title: "Lab Reflection",
    detail: "Science · Due 11:59 PM",
    color: "lilac",
    route: "assignments",
  },
  {
    day: "28",
    month: "FEB",
    title: "English Consultation",
    detail: "English · 3:00 PM",
    color: "mint",
    route: "consultation",
  },
];
export const teachers = [
  {
    name: "Farhana Islam",
    subject: "Mathematics",
    initial: "FI",
    bio: "I help students build confidence with algebra and problem solving.",
  },
  {
    name: "Tanvir Rahman",
    subject: "Science",
    initial: "TR",
    bio: "Bring your questions about experiments, biology, and the natural world.",
  },
  {
    name: "Sadia Noor",
    subject: "English",
    initial: "SN",
    bio: "We can work through reading strategies, evidence, and essay writing together.",
  },
];
export const baseline: Attempt[] = [
  {
    lesson: "algebra",
    segment: 0,
    answers: [0, 1, 2, 3],
    score: 4,
    questions: [],
  },
  {
    lesson: "algebra",
    segment: 1,
    answers: [0, 1, 2, 3],
    score: 4,
    questions: [],
  },
];
export const initial: State = {
  attempts: baseline,
  notes: seedNotes,
  votes: {},
  auctions: [seedNotes[1].id],
  bids: {},
  comments: {},
  schedule: [],
  flags: [],
  watched: ["algebra:0", "algebra:1"],
  removed: [],
  submissions: {},
  bookings: [],
  feedback: [],
  custom: [],
  attendance: [],
};

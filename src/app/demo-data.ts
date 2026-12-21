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
    body: "Step-by-step inverse operations, word problems, and graph checks for solving linear equations.",
    requests: 9,
    threshold: 10,
    status: "requested",
  },
  {
    id: "study-kinematics",
    title: "Kinematics & velocity-time graphs",
    subject: "Physics",
    author: "Tahmid Chowdhury",
    teacherName: "Tanvir Rahman",
    body: "Complete formulas, displacement area rules, and worked graph problems requested by 11 students.",
    requests: 11,
    threshold: 10,
    status: "preparing",
  },
  {
    id: "study-photosynthesis",
    title: "Photosynthesis revision sheet",
    subject: "Science",
    author: "Nusrat Jahan",
    teacherName: "Tanvir Rahman",
    body: "Reactants, products, light-dependent stages, and exam diagrams prepared by teacher after 12 student requests.",
    notesContent:
      "PHOTOSYNTHESIS REVISION NOTES\n\n1. Balanced Equation:\n6CO2 + 6H2O + Light Energy → C6H12O6 + 6O2\n\n2. Key Stages:\n- Light-dependent reactions occur in thylakoid membranes and produce ATP & NADPH.\n- Calvin cycle (light-independent) occurs in the stroma and fixes CO2 into glucose.\n\n3. Limiting Factors:\nLight intensity, CO2 concentration, and temperature.",
    requests: 12,
    threshold: 10,
    status: "published",
    startingBid: 100,
    ends: Date.now() + 86400000,
  },
  {
    id: "study-won-demo",
    title: "Persuasive Essay & Evidence Guide",
    subject: "English",
    author: "Kabir Hasan",
    teacherName: "Sadia Noor",
    body: "Structure for claims, counterarguments, transitions, and paragraph cohesion. Bidding ended — highest bidder can pay to unlock.",
    notesContent:
      "PERSUASIVE PARAGRAPH & ESSAY GUIDE\n\n1. Claim: State a clear, debatable thesis in one crisp sentence.\n2. Evidence: Use concrete data, quotes, or verified examples.\n3. Warrant / Analysis: Explain explicitly why your evidence proves your claim.\n4. Counterargument: Acknowledge one opposing view and refute it respectfully.",
    requests: 14,
    threshold: 10,
    status: "published",
    startingBid: 120,
    ends: Date.now() - 60000,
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
  auctions: [seedNotes[2].id, seedNotes[3].id],
  bids: { [seedNotes[3].id]: 250 },
  paidNotes: {},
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

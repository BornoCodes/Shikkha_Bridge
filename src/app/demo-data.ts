import type { Attempt, Lesson } from "../features/lessons/lesson.model";
import type { Note } from "../features/marketplace/marketplace.model";
import type { State } from "../features/workspace/workspace.model";

export const lessons: Lesson[] = [
  {
    id: "algebra",
    title: "Linear Equations",
    subject: "Mathematics",
    teacher: "Ms. Farhana Islam",
    minutes: 24,
    color: "mint",
    segments: [
      {
        title: "Understanding variables",
        transcript:
          "A variable is a symbol that stands for an unknown number. An equation states that two expressions are equal. A solution makes both sides of an equation equal.",
        video: "/lesson-media/segment-1.mp4",
      },
      {
        title: "Solving one-step equations",
        transcript:
          "Solve an equation by isolating the variable. Use inverse operations such as subtraction to undo addition. Apply the same operation to both sides to keep the equation balanced.",
        video: "/lesson-media/segment-2.mp4",
      },
      {
        title: "Solving two-step equations",
        transcript:
          "In 2x + 3 = 11, subtract 3 from both sides to get 2x = 8. Divide both sides by 2 to find x = 4. Check the solution by substituting it into the original equation.",
        video: "/lesson-media/segment-3.mp4",
        questions: [
          {
            prompt: "What should you do first to solve 2x + 3 = 11?",
            options: [
              "Divide by 3",
              "Subtract 3 from both sides",
              "Add 11 to both sides",
              "Multiply by 2",
            ],
            correct: 1,
            explanation: "Subtracting 3 undoes the addition and leaves 2x = 8.",
            timestamp: 0,
          },
          {
            prompt: "What is x when 2x + 3 = 11?",
            options: ["8", "5", "4", "7"],
            correct: 2,
            explanation: "After subtracting 3, divide 8 by 2.",
            timestamp: 9,
          },
          {
            prompt: "What operation undoes multiplication by 2?",
            options: [
              "Division by 2",
              "Addition by 2",
              "Subtraction by 2",
              "Squaring",
            ],
            correct: 0,
            explanation: "Division and multiplication are inverse operations.",
            timestamp: 9,
          },
          {
            prompt: "How can you check the solution?",
            options: [
              "Remove x",
              "Round the number",
              "Ignore the right side",
              "Substitute x into the original equation",
            ],
            correct: 3,
            explanation:
              "Substitution verifies that both sides have equal values.",
            timestamp: 15,
          },
        ],
      },
      {
        title: "Working with word problems",
        transcript:
          "Identify the unknown quantity in the problem and assign it a variable. Translate the relationships in the problem into an equation. Solve the equation and check whether the result fits the original context.",
        video: "/lesson-media/segment-4.mp4",
      },
    ],
  },
  {
    id: "biology",
    title: "Photosynthesis",
    subject: "Science",
    teacher: "Mr. Tanvir Rahman",
    minutes: 32,
    color: "peach",
    segments: [
      {
        title: "How plants make food",
        transcript:
          "Photosynthesis uses light energy to turn water and carbon dioxide into glucose and oxygen. Chlorophyll absorbs light in the chloroplasts. Stomata allow gases to move between the leaf and the air.",
        video: "/lesson-media/segment-5.mp4",
      },
      {
        title: "What affects photosynthesis?",
        transcript:
          "Light intensity, temperature and carbon dioxide affect the rate of photosynthesis. A limiting factor slows down the process even when the other factors are abundant. Plants use glucose for growth and store some of it as starch.",
        video: "/lesson-media/segment-6.mp4",
      },
      {
        title: "Explaining the oxygen cycle",
        transcript:
          "Photosynthesis releases oxygen while removing carbon dioxide from the air. Respiration uses oxygen and releases carbon dioxide. These processes help cycle gases through living systems.",
        video: "/lesson-media/segment-7.mp4",
      },
    ],
  },
  {
    id: "english",
    title: "Writing with Purpose",
    subject: "English",
    teacher: "Ms. Sadia Noor",
    minutes: 18,
    color: "lilac",
    segments: [
      {
        title: "Know your audience",
        transcript:
          "An audience is the intended reader of a piece of writing. Purpose shapes the choices a writer makes about tone and structure. Evidence supports the claims that a writer asks readers to accept.",
        video: "/lesson-media/segment-8.mp4",
      },
      {
        title: "Structure your argument",
        transcript:
          "A topic sentence introduces the main idea of a paragraph. Supporting evidence backs up that idea. An explanation connects the evidence to the main argument.",
        video: "/lesson-media/segment-9.mp4",
      },
    ],
  },
];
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

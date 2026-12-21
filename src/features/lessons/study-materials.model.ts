import type {
  Lesson,
  Question,
  Segment,
  StructuredSummary,
} from "./lesson.model";
import { api } from "../../shared/api";

export function generateAssignment(lesson: Lesson, token: string) {
  return api<string[]>(
    "/study/assignment",
    {
      lessonId: lesson.id,
      title: lesson.title,
      transcript: lesson.segments
        .map((item) => item.transcript)
        .join("\n")
        .slice(0, 60000),
    },
    token,
  );
}

export function videoTime(seconds: number) {
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}

export function structuredSummaryFor(
  segment: Segment,
  lessonTitle: string,
): StructuredSummary {
  if (segment.structuredSummary) return segment.structuredSummary;
  const cleaned = segment.transcript
    .replace(/\[\d+(?:\.\d+)?s\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const sentences = cleaned
    .split(/(?<=[.!?।])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.split(/\s+/).length >= 4);

  const sessionOverview =
    sentences.slice(0, 2).join(" ") ||
    `This session covers ${segment.title} as part of ${lessonTitle}.`;

  const keyTopics = [
    segment.title,
    ...sentences
      .slice(0, 3)
      .map((s) =>
        s
          .split(/\s+/)
          .slice(0, 5)
          .join(" ")
          .replace(/[.,;:!?]+$/, ""),
      ),
  ]
    .filter((v, i, arr) => Boolean(v) && arr.indexOf(v) === i)
    .slice(0, 4);

  const importantConcepts = sentences.slice(0, 3).map((sentence, idx) => {
    const match =
      /\b([A-Za-z][A-Za-z0-9 -]{2,32}?)\s+(?:is|are|means|refers to|equals|helps)\b/i.exec(
        sentence,
      );
    const term = match
      ? match[1].trim().replace(/^./, (c) => c.toUpperCase())
      : keyTopics[idx] || `Key Concept ${idx + 1}`;
    return { term, explanation: sentence };
  });

  const keyTakeaways = sentences.slice(0, 4);
  if (!keyTakeaways.length) {
    keyTakeaways.push(sessionOverview);
  }

  const conclusion = `Overall, this session on "${segment.title}" explains the essential foundations of ${lessonTitle} to prepare you for the quiz and follow-up assignment.`;

  return {
    sessionOverview,
    keyTopics,
    importantConcepts:
      importantConcepts.length > 0
        ? importantConcepts
        : [{ term: segment.title, explanation: sessionOverview }],
    keyTakeaways,
    conclusion,
    text: sessionOverview,
  };
}

function shuffleWithAnswer(options: string[], correctIdx: number) {
  const tagged = options.map((text, idx) => ({
    text,
    isCorrect: idx === correctIdx,
  }));
  for (let i = tagged.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [tagged[i], tagged[j]] = [tagged[j], tagged[i]];
  }
  return {
    options: tagged.map((t) => t.text),
    correct: Math.max(0, tagged.findIndex((t) => t.isCorrect)),
  };
}

export function quizFor(
  segment: Segment,
  previousPrompts: string[] = [],
): Question[] {
  const prevSet = new Set(
    previousPrompts.map((p) => p.trim().toLowerCase()),
  );
  if (segment.questions && segment.questions.length > 0) {
    const unseen = segment.questions.filter(
      (q) => !prevSet.has(q.prompt.trim().toLowerCase()),
    );
    const chosen = (unseen.length >= 4 ? unseen : segment.questions).slice(0, 4);
    return chosen.map((q) => {
      const mixed = shuffleWithAnswer(q.options, q.correct);
      return { ...q, options: mixed.options, correct: mixed.correct };
    });
  }
  const cleaned = segment.transcript
    .replace(/\[\d+(?:\.\d+)?s\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const facts = cleaned
    .split(/(?<=[.!?।])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.split(/\s+/).length >= 4);

  const keywords = Array.from(
    new Set(
      (cleaned.match(/\b[A-Za-z]{5,}\b/g) || []).filter(
        (w) =>
          ![
            "which",
            "about",
            "their",
            "there",
            "these",
            "those",
            "where",
            "while",
            "because",
            "through",
            "between",
            "should",
            "could",
            "would",
          ].includes(w.toLowerCase()),
      ),
    ),
  );

  const pickFact = (idx: number) =>
    facts[idx % Math.max(1, facts.length)] ||
    `This lesson segment explains ${segment.title}.`;

  const kw0 = keywords[0] || segment.title;
  const kw1 = keywords[1] || "process";
  const kw2 = keywords[2] || "concept";
  const kw3 = keywords[3] || "method";

  const q1Fact = pickFact(0);
  const blankTarget =
    keywords.find((w) => new RegExp(`\\b${w}\\b`, "i").test(q1Fact)) || kw0;
  const blanked = q1Fact.replace(new RegExp(`\\b${blankTarget}\\b`, "i"), "_____");

  const rawQuestions: Array<{
    prompt: string;
    options: string[];
    correct: number;
    explanation: string;
    timestamp: number;
  }> = [
    {
      prompt: `Complete the key idea from "${segment.title}": "${blanked}"`,
      options: [
        blankTarget,
        kw1 !== blankTarget ? kw1 : "Unrelated variable",
        kw2 !== blankTarget ? kw2 : "Reverse hypothesis",
        kw3 !== blankTarget ? kw3 : "Static constant",
      ],
      correct: 0,
      explanation: q1Fact,
      timestamp: 0,
    },
    {
      prompt: `According to "${segment.title}", which statement is accurately explained in the video?`,
      options: [
        pickFact(1),
        `${kw0} plays no role anywhere in ${segment.title}.`,
        `The video advises skipping ${kw1} when solving problems.`,
        `${segment.title} cannot be applied to real examples.`,
      ],
      correct: 0,
      explanation: pickFact(1),
      timestamp: 6,
    },
    {
      prompt: `True or False: ${pickFact(2)}`,
      options: ["True", "False"],
      correct: 0,
      explanation: `True — the lesson explicitly states: "${pickFact(2)}"`,
      timestamp: 12,
    },
    {
      prompt: `Which takeaway best summarizes an important point from "${segment.title}"?`,
      options: [
        pickFact(3),
        `Ignore ${kw2} and focus only on memorizing unrelated numbers.`,
        `${kw0} and ${kw1} always cancel each other out completely.`,
        `There is no cause-and-effect relationship discussed in this lesson.`,
      ],
      correct: 0,
      explanation: pickFact(3),
      timestamp: 18,
    },
  ];

  return rawQuestions.map((q) => {
    if (q.options.length <= 2) return q;
    const mixed = shuffleWithAnswer(q.options, q.correct);
    return { ...q, options: mixed.options, correct: mixed.correct };
  });
}

export const assignmentFor = (lesson: Lesson) => [
  "Broad question: Explain how the main ideas from " +
    lesson.title +
    " connect. Use examples from at least two segments to support your explanation.",
  "Short question: In two sentences, summarize the main idea of “" +
    lesson.segments[0].title +
    "”.",
];

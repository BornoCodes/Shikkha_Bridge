import type { Lesson } from "../lessons/lesson.model";

export type AssignmentQuestionType =
  | "mcq"
  | "true_false"
  | "short_answer"
  | "conceptual"
  | "application";

export const QUESTION_TYPE_LABELS: Record<AssignmentQuestionType, string> = {
  mcq: "Multiple Choice (MCQ)",
  true_false: "True / False",
  short_answer: "Short Answer",
  conceptual: "Conceptual",
  application: "Application-Based",
};

export type AssignmentQuestion = {
  id: string;
  type: AssignmentQuestionType;
  prompt: string;
  marks: number;
  options?: string[];
  correctIndex?: number;
  expectedAnswer?: string;
  keywords?: string[];
  explanation?: string;
};

export type QuestionGradeResult = {
  questionId: string;
  type: AssignmentQuestionType;
  isObjective: boolean;
  correct?: boolean;
  earnedMarks: number;
  maxMarks: number;
  studentAnswer: string | number | null;
  expectedAnswer?: string;
  explanation: string;
  feedback: string;
};

export type AssignmentSubmission = {
  id: string;
  assignmentId: string;
  courseId: string;
  studentId?: string;
  studentName?: string;
  answers: Record<string, string | number>;
  objectiveScore: number;
  objectiveTotal: number;
  subjectiveScore: number;
  subjectiveTotal: number;
  totalScore: number;
  totalMarks: number;
  questionResults: QuestionGradeResult[];
  overallFeedback: string;
  submittedAt: string;
};

export type StudentAssignment = {
  id: string;
  courseId: string;
  title: string;
  subject: string;
  teacherName: string;
  totalMarks: number;
  objectiveMarks: number;
  approvedAt: string | null;
  questions: AssignmentQuestion[];
  submission: AssignmentSubmission | null;
};

export type TeacherAssignmentRecord = {
  id: string;
  courseId: string;
  teacherId: string;
  teacherName: string;
  title: string;
  subject: string;
  status: "draft" | "approved";
  questions: AssignmentQuestion[];
  totalMarks: number;
  objectiveMarks: number;
  createdAt: string;
  updatedAt: string;
  approvedAt: string | null;
};

export type TeacherCourseAssignment = {
  courseId: string;
  courseTitle: string;
  subject: string;
  assignment: TeacherAssignmentRecord | null;
  submissionCount: number;
  submissions: Array<{
    id: string;
    studentName: string;
    objectiveScore: number;
    objectiveTotal: number;
    subjectiveScore: number;
    subjectiveTotal: number;
    totalScore: number;
    totalMarks: number;
    submittedAt: string;
  }>;
};

export function demoAssignmentFor(lesson: Lesson): StudentAssignment {
  const firstSeg = lesson.segments[0];
  const secondSeg = lesson.segments[1] || firstSeg;
  const firstQ = firstSeg.questions?.[0];
  const secondQ = secondSeg.questions?.[0] || firstSeg.questions?.[1];
  const sentences = lesson.segments
    .flatMap((s) => s.transcript.split(/(?<=[.!?])\s+/))
    .map((s) => s.trim())
    .filter((s) => s.split(/\s+/).length >= 5);
  const fact1 = sentences[0] || `Core concepts from ${lesson.title}.`;
  const fact2 = sentences[1] || fact1;
  const fact3 = sentences[2] || fact2;

  const questions: AssignmentQuestion[] = [
    {
      id: "q1",
      type: "mcq",
      prompt: firstQ
        ? firstQ.prompt
        : `Which statement best summarizes the opening idea of ${lesson.title}?`,
      marks: 2,
      options: firstQ
        ? firstQ.options
        : [
            fact1,
            "The topic avoids using structured steps.",
            "No relationship exists between the variables.",
            "The session does not cover any definitions.",
          ],
      correctIndex: firstQ ? firstQ.correct : 0,
      explanation: firstQ ? firstQ.explanation : fact1,
    },
    {
      id: "q2",
      type: "mcq",
      prompt: secondQ
        ? secondQ.prompt
        : `Which idea is explained in "${secondSeg.title}"?`,
      marks: 2,
      options: secondQ
        ? secondQ.options
        : [
            "None of the concepts apply to problem solving.",
            fact2,
            "All values remain unchanged regardless of operations.",
            "The evidence contradicts the main claim.",
          ],
      correctIndex: secondQ ? secondQ.correct : 1,
      explanation: secondQ ? secondQ.explanation : fact2,
    },
    {
      id: "q3",
      type: "true_false",
      prompt: `True or False: ${fact1}`,
      marks: 1,
      options: ["True", "False"],
      correctIndex: 0,
      explanation: `True — directly taught in "${firstSeg.title}".`,
    },
    {
      id: "q4",
      type: "true_false",
      prompt: `True or False: The session "${lesson.title}" stated that none of the concepts in "${secondSeg.title}" relate to "${firstSeg.title}".`,
      marks: 1,
      options: ["True", "False"],
      correctIndex: 1,
      explanation: `False — the segments build on each other across ${lesson.title}.`,
    },
    {
      id: "q5",
      type: "short_answer",
      prompt: `Short Answer: In 2–3 sentences, state the main rule or takeaway taught in "${firstSeg.title}".`,
      marks: 2,
      expectedAnswer: fact1,
      keywords: fact1
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, "")
        .split(/\s+/)
        .filter((w) => w.length >= 4)
        .slice(0, 5),
      explanation: `Reference takeaway: ${fact1}`,
    },
    {
      id: "q6",
      type: "conceptual",
      prompt: `Conceptual Question: Explain how "${firstSeg.title}" connects to "${secondSeg.title}" in ${lesson.title}.`,
      marks: 3,
      expectedAnswer: `${fact1} ${fact2}`,
      keywords: `${fact1} ${fact2}`
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, "")
        .split(/\s+/)
        .filter((w) => w.length >= 4)
        .slice(0, 6),
      explanation: `Key connection: ${fact1} ${fact2}`,
    },
    {
      id: "q7",
      type: "application",
      prompt: `Application-Based Question: Apply what you learned in "${lesson.title}" to a worked example of your own and explain each step clearly.`,
      marks: 4,
      expectedAnswer: `Demonstrate a step-by-step worked example applying: ${fact3}`,
      keywords: fact3
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, "")
        .split(/\s+/)
        .filter((w) => w.length >= 4)
        .slice(0, 6),
      explanation: `Apply the session principle: ${fact3}`,
    },
  ];

  const totalMarks = questions.reduce((s, q) => s + q.marks, 0);
  const objectiveMarks = questions
    .filter((q) => q.type === "mcq" || q.type === "true_false")
    .reduce((s, q) => s + q.marks, 0);

  return {
    id: `demo:${lesson.id}`,
    courseId: lesson.id,
    title: `${lesson.title} — Session Assignment`,
    subject: lesson.subject,
    teacherName: lesson.teacher,
    totalMarks,
    objectiveMarks,
    approvedAt: new Date().toISOString(),
    questions,
    submission: null,
  };
}

export function gradeAssignmentLocally(
  assignment: StudentAssignment,
  answers: Record<string, string | number>,
): AssignmentSubmission {
  let objectiveScore = 0;
  let objectiveTotal = 0;
  let subjectiveScore = 0;
  let subjectiveTotal = 0;
  const questionResults: QuestionGradeResult[] = [];

  for (const q of assignment.questions) {
    const val = answers[q.id];
    const isObj = q.type === "mcq" || q.type === "true_false";
    if (isObj) {
      objectiveTotal += q.marks;
      const picked =
        val === undefined || val === "" ? -1 : Number(val);
      const correct = picked === q.correctIndex;
      const earned = correct ? q.marks : 0;
      objectiveScore += earned;
      const expectedLabel =
        q.options && typeof q.correctIndex === "number"
          ? q.options[q.correctIndex]
          : undefined;
      questionResults.push({
        questionId: q.id,
        type: q.type,
        isObjective: true,
        correct,
        earnedMarks: earned,
        maxMarks: q.marks,
        studentAnswer: picked >= 0 ? picked : null,
        expectedAnswer: expectedLabel,
        explanation: q.explanation || "",
        feedback: correct
          ? `Correct! +${q.marks} / ${q.marks} marks.`
          : `Incorrect (0 / ${q.marks} marks). Correct answer: ${expectedLabel || "See explanation"}.`,
      });
    } else {
      subjectiveTotal += q.marks;
      const text = typeof val === "string" ? val.trim() : "";
      const words = text.split(/\s+/).filter(Boolean);
      const lower = text.toLowerCase();
      const keywords = q.keywords || [];
      const matched = keywords.filter((kw) => lower.includes(kw));
      let ratio = 0;
      if (words.length >= 6) {
        if (keywords.length > 0) {
          ratio = Math.min(
            1,
            (matched.length / Math.min(keywords.length, 4)) * 0.75 +
              (words.length >= 16 ? 0.35 : 0.2),
          );
        } else {
          ratio = words.length >= 16 ? 0.85 : 0.6;
        }
      } else if (words.length > 0) {
        ratio = 0.25;
      }
      const earned = Math.min(q.marks, Math.round(q.marks * ratio));
      subjectiveScore += earned;
      questionResults.push({
        questionId: q.id,
        type: q.type,
        isObjective: false,
        earnedMarks: earned,
        maxMarks: q.marks,
        studentAnswer: text,
        expectedAnswer: q.expectedAnswer,
        explanation: q.explanation || "",
        feedback:
          words.length === 0
            ? "No response entered. Review the model answer below."
            : matched.length > 0
              ? `Covered key session concepts (${matched.join(", ")}). Auto-assessed ${earned}/${q.marks} marks.`
              : `Response recorded (${earned}/${q.marks} marks). Compare with the reference answer below.`,
      });
    }
  }

  const totalScore = objectiveScore + subjectiveScore;
  const totalMarks = objectiveTotal + subjectiveTotal;
  const pct = totalMarks > 0 ? Math.round((totalScore / totalMarks) * 100) : 0;

  return {
    id: `local-${assignment.id}`,
    assignmentId: assignment.id,
    courseId: assignment.courseId,
    answers,
    objectiveScore,
    objectiveTotal,
    subjectiveScore,
    subjectiveTotal,
    totalScore,
    totalMarks,
    questionResults,
    overallFeedback: `You scored ${totalScore}/${totalMarks} (${pct}%) — including ${objectiveScore}/${objectiveTotal} on auto-graded objective questions.`,
    submittedAt: new Date().toISOString(),
  };
}

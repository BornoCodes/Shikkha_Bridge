import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import { DataSource, In } from "typeorm";
import { Account } from "../accounts/accounts.model";
import { Course, SegmentMaterials } from "../lessons/lessons.model";
import {
  AssignmentQuestion,
  AssignmentQuestionType,
  AssignmentSubmission,
  LessonAssignment,
  QuestionGradeResult,
} from "./assignment.model";
import { studyRequest } from "./study-client";
import { str } from "../../shared/fields";

const VALID_TYPES = new Set<AssignmentQuestionType>([
  "mcq",
  "true_false",
  "short_answer",
  "conceptual",
  "application",
]);

function isObjectiveType(type: AssignmentQuestionType) {
  return type === "mcq" || type === "true_false";
}

function sanitizeQuestions(raw: unknown): AssignmentQuestion[] {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > 20) {
    throw new BadRequestException("Provide between 1 and 20 assignment questions.");
  }
  return raw.map((item, idx) => {
    if (!item || typeof item !== "object") {
      throw new BadRequestException("Invalid question entry.");
    }
    const q = item as Record<string, unknown>;
    const type = String(q.type || "") as AssignmentQuestionType;
    if (!VALID_TYPES.has(type)) {
      throw new BadRequestException(`Unsupported question type: ${type}`);
    }
    const prompt = str(q.prompt, 1200);
    const marks = Math.max(1, Math.min(20, Math.round(Number(q.marks) || 1)));
    const explanation = str(q.explanation ?? "", 1000, false);
    const id = str(q.id ?? `q${idx + 1}`, 40) || `q${idx + 1}`;

    if (type === "mcq") {
      const options = Array.isArray(q.options)
        ? q.options.map((opt) => str(opt, 300)).slice(0, 4)
        : [];
      if (options.length < 2) {
        throw new BadRequestException("MCQ questions require at least 2 options.");
      }
      const correctIndex = Number(q.correctIndex);
      if (
        !Number.isInteger(correctIndex) ||
        correctIndex < 0 ||
        correctIndex >= options.length
      ) {
        throw new BadRequestException("Select a valid correct option for each MCQ.");
      }
      return {
        id,
        type,
        prompt,
        marks,
        options,
        correctIndex,
        explanation,
      };
    }

    if (type === "true_false") {
      const correctIndex = Number(q.correctIndex) === 1 ? 1 : 0;
      return {
        id,
        type,
        prompt,
        marks,
        options: ["True", "False"],
        correctIndex,
        explanation,
      };
    }

    const expectedAnswer = str(q.expectedAnswer ?? "", 1500, false);
    const keywords = Array.isArray(q.keywords)
      ? q.keywords
          .map((kw) => String(kw || "").trim().toLowerCase())
          .filter(Boolean)
          .slice(0, 12)
      : [];
    return {
      id,
      type,
      prompt,
      marks,
      expectedAnswer,
      keywords,
      explanation,
    };
  });
}

function computeTotals(questions: AssignmentQuestion[]) {
  const totalMarks = questions.reduce((sum, q) => sum + q.marks, 0);
  const objectiveMarks = questions
    .filter((q) => isObjectiveType(q.type))
    .reduce((sum, q) => sum + q.marks, 0);
  return { totalMarks, objectiveMarks };
}

@Injectable()
export class AssignmentsService {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  private async lessonTranscriptAndSummary(course: Course) {
    const mats = await this.db
      .getRepository(SegmentMaterials)
      .findBy({ course: course.id });
    const bySegment = new Map(mats.map((m) => [m.segment, m]));
    const segments: Array<Record<string, any>> = Array.isArray(
      course.data.segments,
    )
      ? course.data.segments
      : [];
    const transcripts: string[] = [];
    const summaries: string[] = [];

    segments.forEach((seg, idx) => {
      const mat = bySegment.get(idx);
      const t = (seg.transcript || mat?.transcript || "").trim();
      if (t) transcripts.push(t);
      const s = (mat?.summary || mat?.structuredSummary?.text || "").trim();
      if (s) summaries.push(s);
    });

    return {
      transcript: transcripts.join("\n\n").slice(0, 55000),
      summary: summaries.join("\n\n").slice(0, 14000),
    };
  }

  /** Called automatically after video transcript & summary are prepared, or manually by teacher. */
  async ensureDraftForCourse(courseId: string, forceRegenerate = false) {
    const course = await this.db
      .getRepository(Course)
      .findOneBy({ id: courseId, removed: false });
    if (!course || !course.data.owner) return null;

    const repo = this.db.getRepository(LessonAssignment);
    const existing = await repo.findOneBy({ courseId: course.id });
    if (existing && !forceRegenerate) return existing;

    const { transcript, summary } = await this.lessonTranscriptAndSummary(course);
    if (!transcript) {
      throw new BadRequestException(
        "The lesson transcript is not ready yet. Wait for video transcription to finish or add captions.",
      );
    }

    const generated = await studyRequest("assignment-structured", {
      transcript,
      summary,
      title: String(course.data.title || "Lesson Assignment"),
    });
    const questions = sanitizeQuestions(generated);
    const { totalMarks, objectiveMarks } = computeTotals(questions);

    if (existing) {
      existing.title = `${course.data.title} — Session Assignment`;
      existing.subject = String(course.data.subject || "General");
      existing.questions = questions;
      existing.totalMarks = totalMarks;
      existing.objectiveMarks = objectiveMarks;
      existing.status = "draft";
      existing.approvedAt = null;
      return repo.save(existing);
    }

    return repo.save({
      courseId: course.id,
      teacherId: String(course.data.owner),
      teacherName: String(course.data.teacher || "Teacher"),
      title: `${course.data.title} — Session Assignment`,
      subject: String(course.data.subject || "General"),
      status: "draft",
      questions,
      totalMarks,
      objectiveMarks,
      approvedAt: null,
    });
  }

  async generateForTeacher(
    teacher: Account,
    courseId: string,
    regenerate = false,
  ) {
    const course = await this.db
      .getRepository(Course)
      .findOneBy({ id: str(courseId, 48), removed: false });
    if (!course || course.data.owner !== teacher.id) {
      throw new NotFoundException("Your lesson could not be found.");
    }
    return this.ensureDraftForCourse(course.id, regenerate);
  }

  async teacherAssignments(teacher: Account) {
    const courses = await this.db
      .getRepository(Course)
      .createQueryBuilder("course")
      .where(
        "course.removed = false AND JSON_UNQUOTE(JSON_EXTRACT(course.data, '$.owner')) = :owner",
        { owner: teacher.id },
      )
      .getMany();

    const assignments = await this.db
      .getRepository(LessonAssignment)
      .findBy({ teacherId: teacher.id });
    const assignmentIds = assignments.map((a) => a.id);
    const submissions = assignmentIds.length
      ? await this.db
          .getRepository(AssignmentSubmission)
          .findBy({ assignmentId: In(assignmentIds) })
      : [];

    const byCourse = new Map(assignments.map((a) => [a.courseId, a]));
    const subsByAssignment = new Map<string, AssignmentSubmission[]>();
    for (const sub of submissions) {
      const list = subsByAssignment.get(sub.assignmentId) || [];
      list.push(sub);
      subsByAssignment.set(sub.assignmentId, list);
    }

    return courses.map((course) => {
      const assignment = byCourse.get(course.id) || null;
      const list = assignment ? subsByAssignment.get(assignment.id) || [] : [];
      return {
        courseId: course.id,
        courseTitle: String(course.data.title || ""),
        subject: String(course.data.subject || ""),
        assignment,
        submissionCount: list.length,
        submissions: list.map((s) => ({
          id: s.id,
          studentName: s.studentName,
          objectiveScore: s.objectiveScore,
          objectiveTotal: s.objectiveTotal,
          subjectiveScore: s.subjectiveScore,
          subjectiveTotal: s.subjectiveTotal,
          totalScore: s.totalScore,
          totalMarks: s.totalMarks,
          submittedAt: s.submittedAt,
        })),
      };
    });
  }

  async updateAssignment(
    teacher: Account,
    id: string,
    input: Record<string, unknown>,
  ) {
    const repo = this.db.getRepository(LessonAssignment);
    const assignment = await repo.findOneBy({ id: str(id, 48) });
    if (!assignment || assignment.teacherId !== teacher.id) {
      throw new NotFoundException("Assignment could not be found.");
    }
    const questions = sanitizeQuestions(input.questions);
    const { totalMarks, objectiveMarks } = computeTotals(questions);
    if (typeof input.title === "string" && input.title.trim()) {
      assignment.title = str(input.title, 160);
    }
    assignment.questions = questions;
    assignment.totalMarks = totalMarks;
    assignment.objectiveMarks = objectiveMarks;
    if (input.approve === true) {
      assignment.status = "approved";
      assignment.approvedAt = new Date();
    }
    return repo.save(assignment);
  }

  async setApproval(teacher: Account, id: string, approve: boolean) {
    const repo = this.db.getRepository(LessonAssignment);
    const assignment = await repo.findOneBy({ id: str(id, 48) });
    if (!assignment || assignment.teacherId !== teacher.id) {
      throw new NotFoundException("Assignment could not be found.");
    }
    assignment.status = approve ? "approved" : "draft";
    assignment.approvedAt = approve ? new Date() : null;
    return repo.save(assignment);
  }

  async studentAssignments(student: Account) {
    const all = await this.db.getRepository(LessonAssignment).find();
    const approved = all.filter((a) => a.status === "approved");
    const pendingCourseIds = all
      .filter((a) => a.status === "draft")
      .map((a) => a.courseId);

    const submissions = await this.db
      .getRepository(AssignmentSubmission)
      .findBy({ studentId: student.id });
    const subByAssignment = new Map(
      submissions.map((s) => [s.assignmentId, s]),
    );

    return {
      assignments: approved.map((a) => {
        const sub = subByAssignment.get(a.id) || null;
        return {
          id: a.id,
          courseId: a.courseId,
          title: a.title,
          subject: a.subject,
          teacherName: a.teacherName,
          totalMarks: a.totalMarks,
          objectiveMarks: a.objectiveMarks,
          approvedAt: a.approvedAt,
          // Hide answer keys until student submits!
          questions: a.questions.map((q) => ({
            id: q.id,
            type: q.type,
            prompt: q.prompt,
            marks: q.marks,
            options: q.options,
            ...(sub
              ? {
                  correctIndex: q.correctIndex,
                  expectedAnswer: q.expectedAnswer,
                  explanation: q.explanation,
                }
              : {}),
          })),
          submission: sub,
        };
      }),
      pendingCourseIds,
    };
  }

  async submitAssignment(
    student: Account,
    id: string,
    input: Record<string, unknown>,
  ) {
    const assignment = await this.db
      .getRepository(LessonAssignment)
      .findOneBy({ id: str(id, 48) });
    if (!assignment || assignment.status !== "approved") {
      throw new ForbiddenException(
        "This assignment is not approved for student submission yet.",
      );
    }
    const rawAnswers =
      input.answers && typeof input.answers === "object"
        ? (input.answers as Record<string, unknown>)
        : {};

    const cleanAnswers: Record<string, string | number> = {};
    let objectiveScore = 0;
    let objectiveTotal = 0;
    let subjectiveScore = 0;
    let subjectiveTotal = 0;
    const questionResults: QuestionGradeResult[] = [];

    for (const q of assignment.questions) {
      const value = rawAnswers[q.id];
      if (isObjectiveType(q.type)) {
        objectiveTotal += q.marks;
        const picked =
          value === undefined || value === null || value === ""
            ? -1
            : Number(value);
        cleanAnswers[q.id] = picked;
        const correct = picked === q.correctIndex;
        const earnedMarks = correct ? q.marks : 0;
        objectiveScore += earnedMarks;
        const expectedLabel =
          q.options && typeof q.correctIndex === "number"
            ? q.options[q.correctIndex]
            : undefined;
        questionResults.push({
          questionId: q.id,
          type: q.type,
          isObjective: true,
          correct,
          earnedMarks,
          maxMarks: q.marks,
          studentAnswer: picked >= 0 ? picked : null,
          expectedAnswer: expectedLabel,
          explanation: q.explanation,
          feedback: correct
            ? `Correct! +${q.marks} / ${q.marks} marks.`
            : `Incorrect (0 / ${q.marks} marks). Correct answer: ${expectedLabel || "See explanation"}.`,
        });
      } else {
        subjectiveTotal += q.marks;
        const text = typeof value === "string" ? value.trim().slice(0, 4000) : "";
        cleanAnswers[q.id] = text;
        const words = text.split(/\s+/).filter(Boolean);
        const lower = text.toLowerCase();
        const keywords = (q.keywords || []).filter(Boolean);
        const matched = keywords.filter((kw) => lower.includes(kw.toLowerCase()));
        let ratio = 0;
        if (words.length >= 6) {
          if (keywords.length > 0) {
            const kwRatio = matched.length / Math.min(keywords.length, 4);
            const lengthBonus = words.length >= 18 ? 0.35 : 0.2;
            ratio = Math.min(1, kwRatio * 0.75 + lengthBonus);
          } else {
            ratio = words.length >= 20 ? 0.85 : 0.6;
          }
        } else if (words.length > 0) {
          ratio = 0.25;
        }
        const earnedMarks = Math.min(q.marks, Math.round(q.marks * ratio));
        subjectiveScore += earnedMarks;

        const feedback =
          words.length === 0
            ? "No answer submitted. Review the model answer below."
            : matched.length > 0
              ? `Good coverage of key concepts (${matched.join(", ")}). Auto-assessed ${earnedMarks} / ${q.marks} marks — compare with the model answer below.`
              : `Answer recorded (${earnedMarks} / ${q.marks} marks). Try connecting key ideas from the video session${keywords.length ? ` such as ${keywords.slice(0, 3).join(", ")}` : ""}.`;

        questionResults.push({
          questionId: q.id,
          type: q.type,
          isObjective: false,
          earnedMarks,
          maxMarks: q.marks,
          studentAnswer: text,
          expectedAnswer: q.expectedAnswer,
          explanation: q.explanation,
          feedback,
        });
      }
    }

    const totalScore = objectiveScore + subjectiveScore;
    const totalMarks = objectiveTotal + subjectiveTotal;
    const pct = totalMarks > 0 ? Math.round((totalScore / totalMarks) * 100) : 0;
    const overallFeedback =
      pct >= 80
        ? `Excellent work! You scored ${totalScore}/${totalMarks} (${pct}%) with ${objectiveScore}/${objectiveTotal} on auto-checked objective questions.`
        : pct >= 55
          ? `Good effort! You scored ${totalScore}/${totalMarks} (${pct}%). Review the explanations on missed questions to strengthen your understanding.`
          : `You scored ${totalScore}/${totalMarks} (${pct}%). Re-read the video transcript and structured summary, then review the model answers below.`;

    const repo = this.db.getRepository(AssignmentSubmission);
    const existing = await repo.findOneBy({
      assignmentId: assignment.id,
      studentId: student.id,
    });
    const record = existing
      ? Object.assign(existing, {
          answers: cleanAnswers,
          objectiveScore,
          objectiveTotal,
          subjectiveScore,
          subjectiveTotal,
          totalScore,
          totalMarks,
          questionResults,
          overallFeedback,
          submittedAt: new Date(),
        })
      : repo.create({
          assignmentId: assignment.id,
          courseId: assignment.courseId,
          studentId: student.id,
          studentName: student.name,
          answers: cleanAnswers,
          objectiveScore,
          objectiveTotal,
          subjectiveScore,
          subjectiveTotal,
          totalScore,
          totalMarks,
          questionResults,
          overallFeedback,
        });
    return repo.save(record);
  }
}

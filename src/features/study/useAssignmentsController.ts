import { useCallback, useEffect, useState } from "react";
import { api } from "../../shared/api";
import type { Props } from "../../app/page-props";
import type { Lesson } from "../lessons/lesson.model";
import {
  demoAssignmentFor,
  gradeAssignmentLocally,
  type AssignmentSubmission,
  type StudentAssignment,
} from "./assignment.model";

export function useAssignmentsController({
  catalog,
  change,
  notice,
  session,
}: Pick<Props, "catalog" | "change" | "notice" | "session">) {
  const [serverAssignments, setServerAssignments] = useState<
    StudentAssignment[]
  >([]);
  const [pendingCourseIds, setPendingCourseIds] = useState<string[]>([]);
  const [localResults, setLocalResults] = useState<
    Record<string, AssignmentSubmission>
  >({});
  const [draftAnswers, setDraftAnswers] = useState<
    Record<string, Record<string, string | number>>
  >({});
  const [submittingId, setSubmittingId] = useState("");
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (!session || session.role !== "student") return;
    setLoading(true);
    try {
      const data = await api<{
        assignments: StudentAssignment[];
        pendingCourseIds: string[];
      }>("/assignments/student", undefined, session.token);
      setServerAssignments(data.assignments);
      setPendingCourseIds(data.pendingCourseIds);
    } catch {
      /* Fallback to bundled demo assignments if API is unavailable */
    } finally {
      setLoading(false);
    }
  }, [session]);

  useEffect(() => {
    void load();
  }, [load]);

  const setAnswer = (
    assignmentId: string,
    questionId: string,
    value: string | number,
  ) => {
    setDraftAnswers((prev) => ({
      ...prev,
      [assignmentId]: {
        ...(prev[assignmentId] || {}),
        [questionId]: value,
      },
    }));
  };

  const assignmentForLesson = (lesson: Lesson): StudentAssignment | null => {
    const serverMatch = serverAssignments.find((a) => a.courseId === lesson.id);
    if (serverMatch) return serverMatch;
    // If signed in and lesson is a teacher-published backend course without approval yet, do NOT expose an unapproved assignment!
    const isBundledDemo = ["algebra", "photosynthesis", "paragraphs"].includes(
      lesson.id,
    );
    if (session && !isBundledDemo) return null;
    const demo = demoAssignmentFor(lesson);
    return {
      ...demo,
      submission: localResults[demo.id] || null,
    };
  };

  const submitStructuredAssignment = async (
    assignment: StudentAssignment,
  ) => {
    const answers = draftAnswers[assignment.id] || {};
    const answeredCount = assignment.questions.filter((q) => {
      const val = answers[q.id];
      return val !== undefined && val !== "" && val !== -1;
    }).length;
    if (answeredCount === 0) {
      notice("Please answer the assignment questions before submitting.");
      return;
    }

    setSubmittingId(assignment.id);
    try {
      let submission: AssignmentSubmission;
      if (session && !assignment.id.startsWith("demo:")) {
        submission = await api<AssignmentSubmission>(
          `/assignments/${assignment.id}/submit`,
          { answers },
          session.token,
        );
        await load();
      } else {
        submission = gradeAssignmentLocally(assignment, answers);
        setLocalResults((prev) => ({ ...prev, [assignment.id]: submission }));
      }
      // Keep existing workspace submission tracker in sync for Progress & Trackers
      change((s) => ({
        ...s,
        submissions: {
          ...s.submissions,
          [assignment.courseId]: `Score ${submission.totalScore}/${submission.totalMarks} (${submission.objectiveScore}/${submission.objectiveTotal} objective)`,
        },
      }));
      notice(
        `Assignment submitted! Score: ${submission.totalScore}/${submission.totalMarks} marks.`,
      );
    } catch (err) {
      notice(
        err instanceof Error ? err.message : "Could not submit assignment.",
      );
    } finally {
      setSubmittingId("");
    }
  };

  return {
    loading,
    pendingCourseIds,
    draftAnswers,
    submittingId,
    setAnswer,
    assignmentForLesson,
    submitStructuredAssignment,
  };
}

import { useEffect, useState, type FormEvent } from "react";
import { api } from "../../shared/api";
import type { Props } from "../../app/page-props";
import type { Lesson, Question } from "./lesson.model";
import { quizFor } from "./study-materials.model";
import { segmentComplete } from "../workspace/workspace.model";

export function useLessonController({
  lesson,
  state,
  change,
  navigate,
  session,
  notice,
}: Pick<Props, "state" | "change" | "navigate" | "session" | "notice"> & {
  lesson: Lesson;
}) {
  const first = lesson.segments.findIndex(
    (_, i) => !segmentComplete(state, lesson, i),
  );
  const unlocked = first === -1 ? lesson.segments.length - 1 : first;
  const params = new URLSearchParams(location.hash.split("?")[1]);
  const requested = params.has("segment")
    ? Number(params.get("segment"))
    : unlocked;
  const [position, setPosition] = useState(
    Number.isInteger(requested)
      ? Math.min(unlocked, Math.max(0, requested))
      : unlocked,
  );
  const [mode, setMode] = useState(""),
    [summary, setSummary] = useState<string[]>([]),
    [questions, setQuestions] = useState<Question[]>([]),
    [answers, setAnswers] = useState<number[]>([]),
    [deadline, setDeadline] = useState(0),
    [now, setNow] = useState(Date.now()),
    [result, setResult] = useState<number | null>(null),
    [busy, setBusy] = useState(false),
    [showTranscript, setShowTranscript] = useState(false),
    [transcripts, setTranscripts] = useState<Record<string, string>>({});
  const segment = lesson.segments[position];
  const segmentKey = lesson.id + ":" + position;
  const segmentStart = segment.start ?? 0;
  const resumeTime = Number(params.get("time"));
  const videoStart =
    position === requested &&
    Number.isSafeInteger(resumeTime) &&
    resumeTime >= segmentStart &&
    (segment.end === undefined || resumeTime < segment.end)
      ? resumeTime
      : segmentStart;
  const generated = state.summaries?.[segmentKey];
  const transcript = segment.transcript || transcripts[segmentKey];
  const linkOnly = Boolean(segment.youtubeId && !transcript);
  const preparing =
    segment.preparation === "queued" || segment.preparation === "processing";
  const videoOnlyCompletion = linkOnly && !preparing;
  const studyInput = { transcript, lessonId: lesson.id, segment: position };
  const transcribe = async () => {
    if (!session) return;
    setBusy(true);
    try {
      const result = await api<{ text: string }>(
        "/lesson/" + lesson.id + "/transcript",
        { segment: position },
        session.token,
      );
      setTranscripts((previous) => ({
        ...previous,
        [segmentKey]: result.text,
      }));
      setShowTranscript(true);
    } catch (error) {
      notice(String(error));
    } finally {
      setBusy(false);
    }
  };
  const markWatched = () =>
    change((s) => {
      if (
        s.watched.includes(segmentKey) &&
        (!videoOnlyCompletion || s.videoCompletions?.[segmentKey])
      )
        return s;
      const time = new Date();
      return {
        ...s,
        watched: s.watched.includes(segmentKey)
          ? s.watched
          : [...s.watched, segmentKey],
        ...(videoOnlyCompletion
          ? {
              videoCompletions: {
                ...s.videoCompletions,
                [segmentKey]: time.toISOString(),
              },
              attendance: [
                ...new Set([...s.attendance, time.toLocaleDateString("en-CA")]),
              ],
            }
          : {}),
      };
    });
  useEffect(() => {
    if (
      videoOnlyCompletion &&
      state.watched.includes(segmentKey) &&
      !state.videoCompletions?.[segmentKey]
    ) {
      markWatched();
    }
  }, [
    markWatched,
    segmentKey,
    state.videoCompletions,
    state.watched,
    videoOnlyCompletion,
  ]);

  const submit = () => {
    const picked = questions.map((_, i) => answers[i] ?? -1);
    const score = questions.filter((q, i) => q.correct === picked[i]).length;
    const attempt = {
      lesson: lesson.id,
      segment: position,
      answers: picked,
      score,
      questions,
      completedAt: new Date().toISOString(),
    };
    change((s) => ({
      ...s,
      attempts: [
        ...s.attempts.filter(
          (a) => a.lesson !== lesson.id || a.segment !== position,
        ),
        attempt,
      ],
      attemptHistory: [...(s.attemptHistory ?? s.attempts), attempt],
      attendance: [
        ...new Set([...s.attendance, new Date().toLocaleDateString("en-CA")]),
      ],
    }));
    setResult(score);
    setDeadline(0);
  };
  useEffect(() => {
    if (!deadline) return;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [deadline]);
  useEffect(() => {
    if (deadline && now >= deadline) submit();
  }, [now, deadline]);
  const note = async () => {
    setBusy(true);
    try {
      const paragraphs =
        generated ??
        (session
          ? await api<string[]>("/study/notes", studyInput, session.token)
          : segment.transcript
              .match(/[^.!?]+[.!?]*/g)
              ?.map((text) => text.trim()) || []);
      if (!paragraphs.length) throw Error();
      change((s) => ({
        ...s,
        summaries: { ...s.summaries, [segmentKey]: paragraphs },
      }));
      setSummary(paragraphs);
      setMode("notes");
    } catch {
      notice("Notes are unavailable. Check the transcript or AI service.");
    } finally {
      setBusy(false);
    }
  };
  const quiz = async () => {
    setBusy(true);
    try {
      const next = session
        ? await api<Question[]>("/study/quiz", studyInput, session.token)
        : quizFor(segment);
      setQuestions(next);
      setAnswers([]);
      setResult(null);
      setNow(Date.now());
      setDeadline(Date.now() + 120000);
      setMode("quiz");
    } catch {
      notice("Quiz generation failed. Try again.");
    } finally {
      setBusy(false);
    }
  };
  const assignment = async () => {
    setBusy(true);
    try {
      const previous = state.assignmentDrafts?.[lesson.id];
      if (
        !previous &&
        session &&
        lesson.segments.every((item) => !item.youtubeId || item.transcript)
      ) {
        const summaries = await Promise.all(
          lesson.segments.map(
            (item, index) =>
              state.summaries?.[lesson.id + ":" + index] ??
              api<string[]>(
                "/study/notes",
                {
                  transcript: item.transcript,
                  lessonId: lesson.id,
                  segment: index,
                },
                session.token,
              ),
          ),
        );
        const prompts = await api<string[]>(
          "/study/assignment",
          { transcript: summaries.flat().join("\n") },
          session.token,
        );
        change((s) => ({
          ...s,
          assignmentDrafts: { ...s.assignmentDrafts, [lesson.id]: prompts },
        }));
      }
      navigate("assignments");
    } catch {
      notice("Assignment generation failed. Try again.");
    } finally {
      setBusy(false);
    }
  };
  const selectSegment = (i: number) => {
    setPosition(i);
    setMode("");
    setResult(null);
  };

  const submitQuiz = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    submit();
  };

  const advanceSegment = () => {
    setPosition(position + 1);
    setMode("");
  };

  return {
    unlocked,
    params,
    position,
    setPosition,
    mode,
    summary,
    questions,
    answers,
    setAnswers,
    deadline,
    now,
    result,
    busy,
    showTranscript,
    setShowTranscript,
    segment,
    segmentKey,
    segmentStart,
    videoStart,
    transcript,
    linkOnly,
    preparing,
    videoOnlyCompletion,
    transcribe,
    markWatched,
    note,
    quiz,
    assignment,
    selectSegment,
    submitQuiz,
    advanceSegment,
  };
}

import { useEffect, useState, type FormEvent } from "react";
import { api } from "../../shared/api";
import type { Props } from "../../app/page-props";
import type { Lesson, Question, StructuredSummary } from "./lesson.model";
import { quizFor, structuredSummaryFor } from "./study-materials.model";
import { segmentComplete } from "../workspace/workspace.model";

export function useLessonController({
  lesson,
  state,
  change,
  session,
  notice,
}: Pick<Props, "state" | "change" | "session" | "notice"> & {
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
  const [mode, setMode] = useState("");
  const [summary, setSummary] = useState("");
  const [structuredSummary, setStructuredSummary] =
    useState<StructuredSummary | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<number[]>([]);
  const [deadline, setDeadline] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [result, setResult] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [showTranscript, setShowTranscript] = useState(false);
  const [transcripts, setTranscripts] = useState<Record<string, string>>({});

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
  const transcript = segment.transcript || transcripts[segmentKey];
  const linkOnly = Boolean((segment.youtubeId || lesson.sourceType === "uploaded") && !transcript);
  const preparing =
    segment.preparation === "queued" || segment.preparation === "processing";
  const videoOnlyCompletion =
    (linkOnly || segment.quizAvailable === false) && !preparing;
  const studyInput = {
    transcript,
    lessonId: lesson.id,
    segment: position,
    title: segment.title,
  };

  const transcribe = async () => {
    if (!session) return;
    setBusy(true);
    try {
      const res = await api<{ text: string }>(
        "/lesson/" + lesson.id + "/transcript",
        { segment: position },
        session.token,
      );
      setTranscripts((previous) => ({
        ...previous,
        [segmentKey]: res.text,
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

  const showSummary = async () => {
    setBusy(true);
    try {
      if (segment.structuredSummary) {
        setStructuredSummary(segment.structuredSummary);
        setSummary(
          segment.structuredSummary.text ||
            segment.structuredSummary.sessionOverview,
        );
        setMode("summary");
        return;
      }
      if (session) {
        const res = await api<{
          text: string;
          structured?: StructuredSummary | null;
        }>("/study/summary", studyInput, session.token);
        setSummary(res.text || res.structured?.sessionOverview || "");
        setStructuredSummary(
          res.structured || structuredSummaryFor({ ...segment, transcript: transcript || res.text }, lesson.title),
        );
        setMode("summary");
      } else {
        const localStructured = structuredSummaryFor(
          { ...segment, transcript: transcript || segment.transcript },
          lesson.title,
        );
        setStructuredSummary(localStructured);
        setSummary(localStructured.sessionOverview);
        setMode("summary");
      }
    } catch {
      notice("Summary is unavailable. Check the transcript or AI service.");
    } finally {
      setBusy(false);
    }
  };

  const quiz = async () => {
    setBusy(true);
    try {
      const previousPrompts = Array.from(
        new Set([
          ...questions.map((q) => q.prompt),
          ...(state.attemptHistory ?? state.attempts)
            .filter((a) => a.lesson === lesson.id && a.segment === position)
            .flatMap((a) => a.questions.map((q) => q.prompt)),
        ]),
      );
      const next = session
        ? await api<Question[]>(
            "/study/quiz",
            { ...studyInput, previousPrompts },
            session.token,
          )
        : quizFor(segment, previousPrompts);
      if (!next.length) {
        notice("This segment has too little study content for a quiz.");
        return;
      }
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

  const selectSegment = (i: number) => {
    setPosition(i);
    setMode("");
    setStructuredSummary(null);
    setResult(null);
  };

  const submitQuiz = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    submit();
  };

  const advanceSegment = () => {
    setPosition(position + 1);
    setMode("");
    setStructuredSummary(null);
  };

  return {
    unlocked,
    params,
    position,
    setPosition,
    mode,
    summary,
    structuredSummary,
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
    showSummary,
    quiz,
    selectSegment,
    submitQuiz,
    advanceSegment,
  };
}

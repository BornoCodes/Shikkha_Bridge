import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  type Attempt as VerifiedAttempt,
  learn,
} from "../learning/learning.model";
import { api } from "../../shared/api";
import type { Props } from "../../app/page-props";
import type { Lesson, Question } from "./lesson.model";
import { quizFor } from "./study-materials.model";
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
  const [mode, setMode] = useState(""),
    [summary, setSummary] = useState(""),
    [verified, setVerified] = useState<VerifiedAttempt>(),
    [submitting, setSubmitting] = useState(false),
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
  const transcript = segment.transcript || transcripts[segmentKey];
  const linkOnly = Boolean(segment.youtubeId && !transcript);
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
  const playback = useRef<{ key: string; time: number; at: number }>({
    key: "",
    time: 0,
    at: 0,
  });
  const savePosition = (value: number) => {
    if (
      !Number.isFinite(value) ||
      value < segmentStart ||
      value > 86400 ||
      (segment.end !== undefined && value >= segment.end)
    )
      return;
    const time = Math.floor(value),
      at = Date.now(),
      previous = playback.current;
    if (previous.key === segmentKey && at - previous.at < 5000) return;
    const delta = previous.key === segmentKey ? time - previous.time : 0;
    const seconds =
      delta > 0 &&
      delta <= (at - previous.at) / 1000 + 2 &&
      at - previous.at < 15000
        ? delta
        : 0;
    playback.current = { key: segmentKey, time, at };
    change((current) => ({
      ...current,
      lessonPositions: {
        ...current.lessonPositions,
        [segmentKey]: {
          time,
          at,
          seconds: Math.min(
            43200,
            (current.lessonPositions?.[segmentKey]?.seconds ?? 0) + seconds,
          ),
        },
      },
    }));
  };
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

  const submit = async () => {
    if (submitting || result !== null) return;
    let reviewed = questions;
    let picked = questions.map((_, i) => answers[i] ?? -1);
    let score = questions.filter((q, i) => q.correct === picked[i]).length;
    let completedAt = new Date().toISOString();
    if (session && verified) {
      setSubmitting(true);
      try {
        const response = await learn<VerifiedAttempt>(
          session.token,
          "/attempts/" + verified.id + "/submit",
          {
            answers: Object.fromEntries(
              questions.map((q, i) => [i, q.options[picked[i]] ?? ""]),
            ),
          },
        );
        reviewed = response.paper.map((q) => ({
          prompt: q.prompt,
          options: q.options,
          correct: q.options.indexOf(q.accepted?.[0] ?? ""),
          explanation: q.explanation ?? "",
          timestamp: q.timestamp ?? segmentStart,
        }));
        picked = reviewed.map((q, i) =>
          q.options.indexOf(response.answers[i] ?? ""),
        );
        score = response.result?.score ?? 0;
        completedAt = response.resultAt ?? completedAt;
        setQuestions(reviewed);
        setAnswers(picked);
      } catch {
        setDeadline(0);
        notice("The quiz could not be submitted. Try submitting again.");
        return;
      } finally {
        setSubmitting(false);
      }
    }
    const attempt = {
      lesson: lesson.id,
      segment: position,
      answers: picked,
      score,
      questions: reviewed,
      completedAt,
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
    if (deadline && now >= deadline) void submit();
  }, [now, deadline]);
  const showSummary = async () => {
    setBusy(true);
    try {
      const overview = session
        ? (
            await api<{ text: string }>(
              "/study/summary",
              studyInput,
              session.token,
            )
          ).text
        : segment.transcript
            .match(/[^.!?]+[.!?]*/g)
            ?.slice(0, 2)
            .join(" ")
            .trim();
      if (!overview) throw Error();
      setSummary(overview);
      setMode("summary");
    } catch {
      notice("Summary is unavailable. Check the transcript or AI service.");
    } finally {
      setBusy(false);
    }
  };
  const quiz = async () => {
    setBusy(true);
    try {
      const server = session
        ? await learn<VerifiedAttempt>(
            session.token,
            "/courses/" + lesson.id + "/quiz/" + position,
            {},
          )
        : undefined;
      const next = server
        ? server.paper.map((item) => ({
            prompt: item.prompt,
            options: item.options,
            correct: -1,
            explanation: "",
            timestamp: segmentStart,
          }))
        : quizFor(segment);
      setVerified(server);
      if (!next.length) {
        notice("This segment has too little study content for a quiz.");
        return;
      }
      setQuestions(next);
      setAnswers(
        server
          ? next.map((item, i) => item.options.indexOf(server.answers[i] ?? ""))
          : [],
      );
      setResult(null);
      setNow(Date.now());
      setDeadline(
        server?.deadline ? Date.parse(server.deadline) : Date.now() + 120000,
      );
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
    setResult(null);
  };

  const submitQuiz = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void submit();
  };

  const chooseAnswer = (index: number, value: number) => {
    setAnswers((previous) => Object.assign([...previous], { [index]: value }));
    if (session && verified) {
      void learn(
        session.token,
        "/attempts/" + verified.id,
        { answers: { [index]: questions[index].options[value] } },
        "PATCH",
      ).catch(() => {});
    }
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
    chooseAnswer,
    submitting,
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
    savePosition,
    showSummary,
    quiz,
    selectSegment,
    submitQuiz,
    advanceSegment,
  };
}

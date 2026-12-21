import { useState } from "react";
import { useLessonController } from "./useLessonController";
import {
  ArrowRight,
  BookOpen,
  Check,
  Clock3,
  LockKeyhole,
  Play,
} from "lucide-react";
import type { Props } from "../../app/page-props";
import type { Lesson } from "./lesson.model";
import { videoTime } from "./study-materials.model";
import { segmentComplete } from "../workspace/workspace.model";

import { YouTubePlayer } from "./YouTubePlayer";
export function LessonView({
  lesson,
  navigate,
  state,
  change,
  session,
  notice,
}: Props & { lesson: Lesson }) {
  const {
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
  } = useLessonController({ lesson, state, change, session, notice });
  const [playbackRun, setPlaybackRun] = useState(0);
  const reviewEnd = Number(params.get("end"));
  const clipEnd = params.has("end") && Number(params.get("segment")) === position &&
    Number.isSafeInteger(reviewEnd) && reviewEnd > videoStart && reviewEnd <= (segment.end ?? 86400)
    ? reviewEnd : undefined;
  const finishPlayback = () => { if (clipEnd === undefined) markWatched(); };
  return (
    <div className="page-stack">
      <p>
        {lesson.subject} · {lesson.teacher} · {lesson.minutes} minutes
      </p>
      <div className="segment-tabs">
        {lesson.segments.map((item, i) => (
          <button
            key={i}
            disabled={i > unlocked || Boolean(deadline)}
            className={"button " + (i === position ? "primary" : "outline")}
            onClick={() => selectSegment(i)}
          >
            {i > unlocked ? (
              <LockKeyhole size={13} />
            ) : segmentComplete(state, lesson, i) ? (
              <Check size={14} />
            ) : (
              <Play size={13} />
            )}{" "}
            {i + 1}. {item.title}
            {item.end !== undefined && (
              <span className="segment-range">
                {videoTime(item.start ?? 0)}–{videoTime(item.end)}
              </span>
            )}
          </button>
        ))}
      </div>
      <article className="panel">
        <h2>{segment.title}</h2>
        {segment.end !== undefined && (
          <p className="mt-1">
            Video segment · {videoTime(segmentStart)}–{videoTime(segment.end)}
          </p>
        )}
        {segment.youtubeId ? (
          <div className="page-stack">
            <YouTubePlayer
              key={segmentKey + ":" + playbackRun}
              id={segment.youtubeId}
              title={segment.title}
              start={videoStart}
              end={clipEnd ?? segment.end}
              onEnded={finishPlayback}
              onPosition={savePosition}
            />
            {videoOnlyCompletion && position < unlocked && (
              <button
                className="button primary justify-self-start"
                onClick={() => setPosition(position + 1)}
              >
                Next segment
              </button>
            )}
          </div>
        ) : segment.video ? (
          <video
            key={segment.video + ":" + playbackRun}
            controls
            preload="metadata"
            src={segment.video}
            onEnded={finishPlayback}
            onTimeUpdate={(event) => {
              const video = event.currentTarget;
              if (clipEnd !== undefined && video.currentTime >= clipEnd) video.pause();
              if (!video.paused) savePosition(video.currentTime);
            }}
            onLoadedMetadata={(event) => {
              if (params.has("time") && videoStart < event.currentTarget.duration)
                event.currentTarget.currentTime = videoStart;
            }}
          >
            {segment.video.startsWith("/lesson-media/") && (
              <track
                kind="captions"
                srcLang="en"
                label="English"
                src={segment.video.replace(/\.mp4$/, ".vtt")}
              />
            )}
          </video>
        ) : (
          <div className="video-demo">
            <BookOpen size={32} />
            <p>{segment.transcript}</p>
            {!state.watched.includes(segmentKey) && (
              <button className="button coral" onClick={markWatched}>
                Mark demo segment complete
              </button>
            )}
          </div>
        )}
        {segment.video && transcript && (
          <details
            open={showTranscript}
            onToggle={(e) => setShowTranscript(e.currentTarget.open)}
          >
            <summary className="text-link cursor-pointer">
              Read transcript
            </summary>
            <p className="whitespace-pre-line">{transcript}</p>
          </details>
        )}
        {segment.video && !state.watched.includes(segmentKey) && (
          <p>Play the segment to the end to continue.</p>
        )}
        {preparing && (
          <p role="status">Preparing the transcript, summary, and quiz…</p>
        )}
        {linkOnly && !preparing && (
          <p>
            Study materials are awaiting YouTube captions. You can still
            complete the video segment.
          </p>
        )}
        <div className="controls">
          {session && segment.video && !segment.youtubeId && !transcript && (
            <button
              className="button outline"
              disabled={busy || Boolean(deadline)}
              onClick={transcribe}
            >
              Generate transcript
            </button>
          )}
          <button
            className="button outline"
            disabled={linkOnly || preparing || busy || Boolean(deadline)}
            onClick={showSummary}
          >
            Summary
          </button>
          <button
            className="button primary"
            disabled={
              linkOnly ||
              preparing ||
              busy ||
              Boolean(deadline) ||
              segment.quizAvailable === false ||
              !state.watched.includes(segmentKey)
            }
            onClick={quiz}
          >
            Quiz
          </button>
        </div>
        {segment.quizAvailable === false && (
          <p>
            This segment has too little study content for a quiz. Finish
            playback to continue.
          </p>
        )}
        {mode === "summary" && (
          <div className="page-stack">
            <h3>Segment summary</h3>
            <p>{summary}</p>
          </div>
        )}
        {mode === "quiz" && (
          <form onSubmit={submitQuiz}>
            <div className="panel-heading">
              <h3>Segment quiz</h3>
              {result === null && (
                <span className="week-pill">
                  <Clock3 size={13} />{" "}
                  {Math.max(0, Math.ceil((deadline - now) / 1000))} seconds
                </span>
              )}
            </div>
            {questions.map((question, i) => (
              <fieldset className="quiz-question" key={i}>
                <legend>
                  {i + 1}. {question.prompt}
                </legend>
                {question.options.map((option, index) => (
                  <label key={index}>
                    <input
                      type="radio"
                      name={"question" + i}
                      checked={answers[i] === index}
                      disabled={result !== null || submitting}
                      onChange={() => chooseAnswer(i, index)}
                    />
                    {option}
                  </label>
                ))}
                {result !== null && <p>{question.explanation}</p>}
              </fieldset>
            ))}
            {result === null ? (
              <button className="button primary" disabled={submitting}>
                Submit quiz
              </button>
            ) : (
              <div className="controls">
                <b>
                  Score {result} / {questions.length}
                </b>
                {session?.role === "student" &&
                  result / questions.length >= 0.5 && (
                    <button
                      type="button"
                      className="button outline"
                      onClick={() => navigate("feedback")}
                    >
                      Rate Your Tutor
                    </button>
                  )}
                {session?.role === "student" && result / questions.length < 0.5 && <>
                  <button type="button" className="button outline" onClick={() =>
                    navigate("mistakes", lesson.id + "?segment=" + position)}>Review segment mistakes</button>
                  <button type="button" className="button outline" onClick={() => { selectSegment(position); setPlaybackRun((run) => run + 1); }}>Rewatch and retry</button>
                </>}
                {position < unlocked && (
                  <button
                    type="button"
                    className="button primary"
                    onClick={advanceSegment}
                  >
                    Next segment <ArrowRight size={15} />
                  </button>
                )}
              </div>
            )}
          </form>
        )}
      </article>
    </div>
  );
}

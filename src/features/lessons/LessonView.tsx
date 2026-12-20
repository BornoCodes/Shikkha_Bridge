import { useLessonController } from "./useLessonController";
import {
  ArrowRight,
  BookOpen,
  Check,
  Clock3,
  Download,
  LockKeyhole,
  Play,
} from "lucide-react";
import { downloadDoc } from "../../shared/download-doc";
import type { Props } from "../../app/page-props";
import type { Lesson } from "./lesson.model";
import { videoTime } from "./study-materials.model";
import { done, segmentComplete } from "../workspace/workspace.model";

import { YouTubePlayer } from "./YouTubePlayer";
export function LessonView({
  lesson,
  state,
  change,
  navigate,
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
  } = useLessonController({ lesson, state, change, navigate, session, notice });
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
              key={segmentKey}
              id={segment.youtubeId}
              title={segment.title}
              start={videoStart}
              end={segment.end}
              onEnded={markWatched}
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
            key={segment.video}
            controls
            preload="metadata"
            src={segment.video}
            onEnded={markWatched}
            onLoadedMetadata={(e) => {
              if (params.has("time"))
                e.currentTarget.currentTime = Number(params.get("time")) || 0;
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
          <p role="status">Preparing the transcript, notes, and quiz…</p>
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
            onClick={note}
          >
            Notes
          </button>
          <button
            className="button primary"
            disabled={
              linkOnly ||
              preparing ||
              busy ||
              Boolean(deadline) ||
              !state.watched.includes(segmentKey)
            }
            onClick={quiz}
          >
            Quiz
          </button>
          {position === lesson.segments.length - 1 && done(state, lesson) && (
            <button
              className="button outline"
              disabled={busy}
              onClick={assignment}
            >
              Assignment
            </button>
          )}
        </div>
        {mode === "notes" && (
          <div className="page-stack">
            <h3>Segment notes</h3>
            <ul className="content-list">
              {summary.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
            <button
              className="button outline justify-self-start"
              onClick={() => downloadDoc(segment.title, summary)}
            >
              <Download size={15} /> Download DOCX
            </button>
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
                      disabled={result !== null}
                      onChange={() =>
                        setAnswers((a) => Object.assign([...a], { [i]: index }))
                      }
                    />
                    {option}
                  </label>
                ))}
                {result !== null && <p>{question.explanation}</p>}
              </fieldset>
            ))}
            {result === null ? (
              <button className="button primary">Submit quiz</button>
            ) : (
              <div className="controls">
                <b>
                  Score {result} / {questions.length}
                </b>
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

import { useLessonController } from "./useLessonController";
import {
  ArrowRight,
  BookOpen,
  Check,
  Clock3,
  FileText,
  LockKeyhole,
  Play,
  Sparkles,
} from "lucide-react";
import type { Props } from "../../app/page-props";
import type { Lesson } from "./lesson.model";
import { videoTime } from "./study-materials.model";
import { segmentComplete } from "../workspace/workspace.model";

import { YouTubePlayer } from "./YouTubePlayer";

export function LessonView({
  lesson,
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
  } = useLessonController({ lesson, state, change, session, notice });

  return (
    <div className="page-stack">
      <p>
        {lesson.subject} · {lesson.teacher} · {lesson.minutes} minutes
        {lesson.sourceType === "uploaded" ? " · Recorded Session Video" : ""}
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
          <div className="page-stack">
            <video
              key={segment.video + ":" + position}
              controls
              preload="metadata"
              src={segment.video}
              onEnded={markWatched}
              onLoadedMetadata={(e) => {
                if (params.has("time"))
                  e.currentTarget.currentTime = Number(params.get("time")) || 0;
                else if (segment.start)
                  e.currentTarget.currentTime = segment.start;
              }}
              onTimeUpdate={(e) => {
                if (
                  segment.end !== undefined &&
                  e.currentTarget.currentTime >= segment.end
                ) {
                  e.currentTarget.pause();
                  markWatched();
                }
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
            {videoOnlyCompletion && position < unlocked && (
              <button
                className="button primary justify-self-start"
                onClick={() => setPosition(position + 1)}
              >
                Next segment
              </button>
            )}
          </div>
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

        {/* Feature 4: Student can read the generated transcript whenever they need it */}
        {transcript && (
          <details
            open={showTranscript}
            onToggle={(e) => setShowTranscript(e.currentTarget.open)}
          >
            <summary className="text-link cursor-pointer">
              <FileText size={14} className="inline" /> Read full video
              transcript
            </summary>
            <div className="panel mt-2">
              <p className="whitespace-pre-line">{transcript}</p>
            </div>
          </details>
        )}

        {segment.video && !state.watched.includes(segmentKey) && (
          <p>Play the segment to the end to unlock the timed quiz.</p>
        )}
        {preparing && (
          <p role="status">
            Automatically transcribing video and generating AI summary & quiz…
          </p>
        )}
        {linkOnly && !preparing && (
          <p>
            Study materials are awaiting video transcription or captions. You
            can still complete the video segment.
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
            <Sparkles size={14} /> AI Summary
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

        {/* Feature 4: Structured 5-section AI Summary */}
        {mode === "summary" && (
          <div className="panel page-stack mt-2">
            <div className="panel-heading">
              <h3>
                <Sparkles size={16} className="inline" /> AI Video Summary
              </h3>
              <span className="week-pill">Available anytime</span>
            </div>
            {structuredSummary ? (
              <div className="page-stack">
                <div>
                  <h3>1. Session Overview</h3>
                  <p>{structuredSummary.sessionOverview}</p>
                </div>
                {structuredSummary.keyTopics.length > 0 && (
                  <div>
                    <h3>2. Key Topics</h3>
                    <ul className="content-list">
                      {structuredSummary.keyTopics.map((topic, i) => (
                        <li key={i}>{topic}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {structuredSummary.importantConcepts.length > 0 && (
                  <div>
                    <h3>3. Important Concepts</h3>
                    <ul className="content-list">
                      {structuredSummary.importantConcepts.map((item, i) => (
                        <li key={i}>
                          <strong>{item.term}:</strong> {item.explanation}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {structuredSummary.keyTakeaways.length > 0 && (
                  <div>
                    <h3>4. Key Takeaways</h3>
                    <ul className="content-list">
                      {structuredSummary.keyTakeaways.map((point, i) => (
                        <li key={i}>{point}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <div>
                  <h3>5. Conclusion</h3>
                  <p>{structuredSummary.conclusion}</p>
                </div>
              </div>
            ) : (
              <p className="whitespace-pre-line">{summary}</p>
            )}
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

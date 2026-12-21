import { usePublishingController } from "./usePublishingController";
import { ArrowRight, Plus, Trash2 } from "lucide-react";
import type { Props } from "../../app/page-props";
import { videoTime } from "./study-materials.model";

import { CaptionsField } from "./CaptionsField";
export function Publish({ page, session, navigate, notice }: Props) {
  const {
    draft,
    setDraft,
    publishing,
    deleting,
    changeRange,
    addSegment,
    owned,
    youtube,
    connecting,
    connectionNotice,
    disconnectYouTube,
    connectYouTube,
    publish,
    deleteLesson,
    retryPreparation,
    saveAudioSource,
    saveCaptions,
  } = usePublishingController({ session, notice });
  if (session?.role !== "teacher" || !session.approved)
    return (
      <div className="panel">An approved teacher account is required.</div>
    );
  return (
    <div className="page-stack">
      {page === "publish" && (
        <section className="panel">
          <h2>Publish a YouTube lesson</h2>
          <p>
            Paste one YouTube link for the entire lesson. Set each segment’s
            start and end in seconds on the original video timeline.
          </p>
          <div className="controls">
            {youtube?.transcriptApiConfigured && (
              <p>
                Automatic caption import is available for videos with captions.
              </p>
            )}
            {youtube?.connected ? (
              <>
                <span>YouTube channel connected</span>
                <button
                  type="button"
                  className="button outline"
                  disabled={connecting}
                  onClick={disconnectYouTube}
                >
                  Disconnect YouTube
                </button>
              </>
            ) : youtube?.configured ? (
              <button
                type="button"
                className="button outline"
                disabled={connecting}
                onClick={connectYouTube}
              >
                Connect YouTube
              </button>
            ) : youtube && !youtube.transcriptApiConfigured ? (
              <p>
                Ask an administrator to configure automatic YouTube caption
                import.
              </p>
            ) : null}
          </div>
          {connectionNotice && <p role="status">{connectionNotice}</p>}
          <form className="form-stack" onSubmit={publish}>
            <label>
              Lesson title
              <input name="title" maxLength={120} required />
            </label>
            <label>
              Subject
              <input name="subject" maxLength={60} required />
            </label>
            <label>
              YouTube video URL
              <input
                type="url"
                name="videoUrl"
                placeholder="https://www.youtube.com/watch?v=…"
                required
              />
            </label>
            <details>
              <summary className="text-link cursor-pointer">
                Add original audio or video (optional)
              </summary>
              <label>
                Original media URL
                <input
                  type="url"
                  name="audioSource"
                  maxLength={1000}
                  placeholder="https://media.example.com/lesson.mp3"
                />
              </label>
              <p>
                Use one file from an approved host that follows the YouTube
                timeline. The app uses the matching excerpt for transcription if
                YouTube captions are unavailable.
              </p>
            </details>
            {draft.map((range, i) => (
              <fieldset className="quiz-question form-stack" key={range.key}>
                <legend>Segment {i + 1}</legend>
                <label>
                  Segment title
                  <input name={"segment" + i} maxLength={120} required />
                </label>
                <div className="segment-time-grid">
                  <label>
                    Start time (seconds)
                    <input
                      type="number"
                      min="0"
                      step="1"
                      required
                      value={range.start}
                      onChange={(e) =>
                        changeRange(range.key, "start", e.target.value)
                      }
                    />
                  </label>
                  <label>
                    End time (seconds)
                    <input
                      type="number"
                      min="1"
                      step="1"
                      required
                      value={range.end}
                      placeholder={String(Number(range.start) + 60)}
                      onChange={(e) =>
                        changeRange(range.key, "end", e.target.value)
                      }
                    />
                  </label>
                </div>
                {range.start !== "" &&
                  range.end !== "" &&
                  Number(range.end) > Number(range.start) && (
                    <p>
                      {videoTime(Number(range.start))}–
                      {videoTime(Number(range.end))} on the original video
                    </p>
                  )}
                <details>
                  <summary className="text-link cursor-pointer">
                    Add captions manually (optional)
                  </summary>
                  <CaptionsField name={"transcript" + i} />
                </details>
                {draft.length > 1 && (
                  <button
                    className="text-link justify-self-start"
                    type="button"
                    disabled={publishing}
                    onClick={() =>
                      setDraft((previous) =>
                        previous.filter((item) => item.key !== range.key),
                      )
                    }
                  >
                    <Trash2 size={14} /> Remove segment {i + 1}
                  </button>
                )}
              </fieldset>
            ))}
            <div className="controls">
              <button
                type="button"
                className="button outline"
                disabled={draft.length >= 12 || publishing}
                onClick={addSegment}
              >
                <Plus size={15} /> Add segment
              </button>
              <button className="button primary" disabled={publishing}>
                {publishing ? "Publishing…" : "Publish lesson"}
              </button>
            </div>
          </form>
        </section>
      )}
      {page === "teaching-lessons" && owned.length === 0 && (
        <section className="panel page-stack">
          <h2>Your published lessons will appear here</h2>
          <button
            className="button primary justify-self-start"
            onClick={() => navigate("publish")}
          >
            <Plus size={16} /> Publish Video Lesson
          </button>
        </section>
      )}
      {owned.length > 0 && (
        <section className="panel page-stack">
          <h2>Study materials for published lessons</h2>
          {owned.map((lesson) => (
            <details key={lesson.id}>
              <summary className="text-link cursor-pointer">
                {lesson.title}
              </summary>
              <div className="controls">
                <button
                  className="button outline"
                  type="button"
                  disabled={Boolean(deleting)}
                  onClick={() => deleteLesson(lesson)}
                >
                  <Trash2 size={15} />{" "}
                  {deleting === lesson.id ? "Deleting…" : "Delete lesson"}
                </button>
              </div>
              {lesson.videoUrl && (
                <a
                  className="text-link mt-2"
                  href={lesson.videoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Original YouTube video <ArrowRight size={14} />
                </a>
              )}
              {lesson.segments.map(
                (segment, index) =>
                  segment.youtubeId && (
                    <div key={index} className="page-stack mt-3">
                      <h3>
                        {index + 1}. {segment.title}
                      </h3>
                      {segment.end !== undefined && (
                        <p>
                          {videoTime(segment.start ?? 0)}–
                          {videoTime(segment.end)}
                        </p>
                      )}
                      {segment.video && (
                        <a
                          className="text-link justify-self-start"
                          href={segment.video}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          View on YouTube <ArrowRight size={14} />
                        </a>
                      )}
                      {segment.preparation === "ready" ? (
                        <p>Transcript, notes, and quiz ready.</p>
                      ) : segment.preparation === "queued" ||
                        segment.preparation === "processing" ? (
                        <p role="status">Preparing study materials…</p>
                      ) : (
                        <>
                          {segment.preparationMessage && (
                            <p>{segment.preparationMessage}</p>
                          )}
                          <button
                            type="button"
                            className="button outline justify-self-start"
                            onClick={() => retryPreparation(lesson, index)}
                          >
                            {segment.preparation
                              ? "Retry preparation"
                              : "Prepare study materials"}
                          </button>
                        </>
                      )}
                      <details>
                        <summary className="text-link cursor-pointer">
                          {segment.hasAudioSource
                            ? "Change original media link"
                            : "Add original audio or video"}
                        </summary>
                        <form
                          className="form-stack mt-3"
                          onSubmit={(event) =>
                            saveAudioSource(event, lesson, index)
                          }
                        >
                          <label>
                            Original media URL
                            <input
                              type="url"
                              name="audioSource"
                              maxLength={1000}
                              placeholder={
                                segment.hasAudioSource
                                  ? "Paste a replacement link or leave blank to remove it"
                                  : "https://media.example.com/lesson.mp3"
                              }
                              required={!segment.hasAudioSource}
                            />
                          </label>
                          <p>
                            Use the original file matching the YouTube timeline.
                            Only approved media hosts can be used.
                          </p>
                          <button className="button outline justify-self-start">
                            Save original media
                          </button>
                        </form>
                      </details>
                      <details>
                        <summary className="text-link cursor-pointer">
                          Add or replace manual captions
                        </summary>
                        <form
                          className="form-stack mt-3"
                          onSubmit={(e) => saveCaptions(e, lesson, index)}
                        >
                          <CaptionsField
                            name="transcript"
                            existing={segment.transcript}
                            required
                          />
                          <button className="button outline justify-self-start">
                            Save captions
                          </button>
                        </form>
                      </details>
                    </div>
                  ),
              )}
            </details>
          ))}
        </section>
      )}
    </div>
  );
}

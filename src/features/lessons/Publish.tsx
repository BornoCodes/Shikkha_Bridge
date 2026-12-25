import { usePublishingController } from "./usePublishingController";
import {
  ArrowRight,
  ClipboardList,
  Plus,
  Trash2,
  Upload,
  Video,
} from "lucide-react";
import type { Props } from "../../app/page-props";
import { videoTime } from "./study-materials.model";
import { CaptionsField } from "./CaptionsField";

export function Publish({ page, session, navigate, notice }: Props) {
  const {
    publishMode,
    setPublishMode,
    draft,
    setDraft,
    publishing,
    uploadStatus,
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
    publishUploadedSession,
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
        <section className="panel page-stack">
          <div className="controls">
            <button
              type="button"
              className={
                "button " + (publishMode === "upload" ? "primary" : "outline")
              }
              onClick={() => setPublishMode("upload")}
            >
              <Upload size={15} /> Upload Recorded Session Video
            </button>
            <button
              type="button"
              className={
                "button " + (publishMode === "youtube" ? "primary" : "outline")
              }
              onClick={() => setPublishMode("youtube")}
            >
              <Video size={15} /> Publish YouTube Lesson
            </button>
          </div>

          {publishMode === "upload" ? (
            <form
              className="form-stack"
              onSubmit={(e) => void publishUploadedSession(e)}
            >
              <h2>Upload a recorded educational session</h2>
              <p>
                Upload your recorded lecture video (MP4, WebM, MOV, or audio up
                to 100 MB). ShikkhaBridge will automatically convert the speech
                to text, generate a structured 5-section AI summary, and create
                a draft AI assignment for you to review and approve.
              </p>
              <label>
                Lesson Title
                <input
                  name="title"
                  maxLength={120}
                  required
                  placeholder="e.g., Newton's Laws of Motion — Recorded Class"
                />
              </label>
              <label>
                Subject
                <input
                  name="subject"
                  maxLength={60}
                  required
                  placeholder="e.g., Physics"
                />
              </label>
              <div className="segment-time-grid">
                <label>
                  Session Section Title
                  <input
                    name="segmentTitle"
                    maxLength={120}
                    placeholder="Full Recorded Session"
                  />
                </label>
                <label>
                  Estimated Duration (minutes)
                  <input
                    type="number"
                    name="minutes"
                    min={1}
                    max={240}
                    defaultValue={15}
                    required
                  />
                </label>
              </div>
              <label>
                Recorded Video File (MP4, WebM, MOV, M4V, MP3, WAV, M4A · max
                100 MB)
                <input
                  type="file"
                  name="videoFile"
                  accept="video/mp4,video/webm,video/quicktime,audio/mpeg,audio/wav,audio/mp4,.mp4,.webm,.mov,.m4v,.mp3,.wav,.m4a"
                  required
                />
              </label>
              <details>
                <summary className="text-link cursor-pointer">
                  Optional: paste transcript or upload captions (if skipping
                  speech-to-text)
                </summary>
                <CaptionsField name="transcript" />
              </details>
              {uploadStatus && <p role="status">{uploadStatus}</p>}
              <button
                className="button primary justify-self-start"
                disabled={publishing}
              >
                <Upload size={15} />{" "}
                {publishing
                  ? "Uploading & Publishing…"
                  : "Upload & Auto-Transcribe Session"}
              </button>
            </form>
          ) : (
            <>
              <h2>Publish a YouTube lesson</h2>
              <p>
                Paste one YouTube link for the entire lesson. Set each segment’s
                start and end in seconds on the original video timeline.
              </p>
              <div className="controls">
                {youtube?.transcriptApiConfigured && (
                  <p>
                    Automatic caption import is available for videos with
                    captions.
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
                    timeline. The app uses the matching excerpt for
                    transcription if YouTube captions are unavailable.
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
            </>
          )}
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
                {lesson.title}{" "}
                {lesson.sourceType === "uploaded"
                  ? "(Recorded Video Upload)"
                  : "(YouTube)"}
              </summary>
              <div className="controls mt-2">
                <button
                  className="button primary"
                  type="button"
                  onClick={() => navigate("teacher-assignments")}
                >
                  <ClipboardList size={15} /> Review AI Assignment
                </button>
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
              {lesson.segments.map((segment, index) => (
                <div key={index} className="page-stack mt-3">
                  <h3>
                    {index + 1}. {segment.title}
                  </h3>
                  {segment.end !== undefined && (
                    <p>
                      {videoTime(segment.start ?? 0)}–{videoTime(segment.end)}
                    </p>
                  )}
                  {segment.youtubeId && segment.video && (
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
                    <p>
                      Transcript, 5-section AI summary, quiz, and draft AI
                      assignment ready.
                    </p>
                  ) : segment.preparation === "queued" ||
                    segment.preparation === "processing" ? (
                    <p role="status">
                      Transcribing video and preparing AI summary & assignment…
                    </p>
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
                  {segment.youtubeId && (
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
                  )}
                  <details>
                    <summary className="text-link cursor-pointer">
                      Add or replace manual captions / transcript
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
              ))}
            </details>
          ))}
        </section>
      )}
    </div>
  );
}

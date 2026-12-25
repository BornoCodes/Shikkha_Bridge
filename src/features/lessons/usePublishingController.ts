import { useEffect, useRef, useState, type FormEvent } from "react";
import { api } from "../../shared/api";
import { field, id } from "../../shared/forms";
import type { Props } from "../../app/page-props";
import type { Lesson } from "./lesson.model";

const firstSegment = () => [{ key: id(), start: "0", end: "" }];

type YouTubeStatus = {
  configured: boolean;
  connected: boolean;
  transcriptApiConfigured?: boolean;
};

export function usePublishingController({
  session,
  notice,
}: Pick<Props, "session" | "notice">) {
  const [publishMode, setPublishMode] = useState<"upload" | "youtube">("upload");
  const [draft, setDraft] = useState(firstSegment);
  const [publishing, setPublishing] = useState(false);
  const [uploadStatus, setUploadStatus] = useState("");
  const [deleting, setDeleting] = useState("");
  const deletedLessons = useRef(new Set<string>());

  const changeRange = (key: string, boundary: "start" | "end", value: string) =>
    setDraft((previous) =>
      previous.map((item) =>
        item.key === key ? { ...item, [boundary]: value } : item,
      ),
    );
  const addSegment = () =>
    setDraft((previous) => [
      ...previous,
      { key: id(), start: previous.at(-1)?.end ?? "", end: "" },
    ]);
  const [owned, setOwned] = useState<
    Pick<
      Lesson,
      "id" | "title" | "videoUrl" | "sourceType" | "uploadedVideoUrl" | "segments"
    >[]
  >([]);
  const [youtube, setYouTube] = useState<YouTubeStatus>();
  const [connecting, setConnecting] = useState(false);
  const [connectionNotice, setConnectionNotice] = useState("");
  const refresh = () =>
    api<typeof owned>("/lessons/owned", undefined, session?.token).then(
      (lessons) =>
        setOwned(
          lessons.filter((lesson) => !deletedLessons.current.has(lesson.id)),
        ),
    );
  const preparingOwned = owned.some((lesson) =>
    lesson.segments.some(
      (segment) =>
        segment.preparation === "queued" ||
        segment.preparation === "processing",
    ),
  );
  useEffect(() => {
    if (session?.role !== "teacher" || !session.approved) return;
    void refresh().catch((error) => notice(String(error)));
    void api<YouTubeStatus>("/youtube/connection", undefined, session.token)
      .then(setYouTube)
      .catch(() =>
        setConnectionNotice("Could not check YouTube connection status."),
      );
    const locationUrl = new URL(window.location.href);
    const outcome = locationUrl.searchParams.get("youtube");
    if (outcome) {
      setConnectionNotice(
        outcome === "connected"
          ? "YouTube connected. Eligible lessons are being prepared."
          : "Could not connect YouTube. Try again using the channel that manages your videos.",
      );
      locationUrl.searchParams.delete("youtube");
      history.replaceState(null, "", locationUrl);
    }
  }, [session]);
  useEffect(() => {
    if (!preparingOwned || !session) return;
    const timer = setInterval(() => void refresh().catch(() => {}), 2500);
    return () => clearInterval(timer);
  }, [preparingOwned, session]);

  const disconnectYouTube = async () => {
    if (!session) return;
    setConnecting(true);
    try {
      await api("/youtube/disconnect", {}, session.token);
      setYouTube((current) => current && { ...current, connected: false });
      setConnectionNotice("YouTube disconnected from ShikkhaBridge.");
    } catch (error) {
      notice(String(error));
    } finally {
      setConnecting(false);
    }
  };

  const connectYouTube = async () => {
    if (!session) return;
    setConnecting(true);
    try {
      const result = await api<{ url: string }>(
        "/youtube/connect",
        {},
        session.token,
      );
      window.location.assign(result.url);
    } catch (error) {
      notice(String(error));
      setConnecting(false);
    }
  };

  /** Feature 4: Upload recorded educational session video and auto-prepare transcript, AI summary & draft assignment. */
  const publishUploadedSession = async (e: FormEvent<HTMLFormElement>) => {
    if (!session) return;
    e.preventDefault();
    if (publishing) return;
    const form = e.currentTarget;
    const data = new FormData(form);
    const file = data.get("videoFile");
    if (!(file instanceof File) || !file.size) {
      notice("Choose a recorded session video or audio file to upload.");
      return;
    }
    if (file.size > 100 * 1024 * 1024) {
      notice("Recorded video must be 100 MB or smaller.");
      return;
    }

    setPublishing(true);
    setUploadStatus("Uploading recorded session video…");
    try {
      const uploadResponse = await fetch("/api/lesson/upload-video", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + session.token,
          "Content-Type": file.type || "application/octet-stream",
          "X-File-Name": encodeURIComponent(file.name),
        },
        body: file,
      });
      if (!uploadResponse.ok) {
        const err = await uploadResponse.json().catch(() => ({}));
        throw new Error(
          err.message || "Could not upload the recorded video file.",
        );
      }
      const uploaded = (await uploadResponse.json()) as {
        videoUrl: string;
        filename: string;
      };

      setUploadStatus(
        "Publishing lesson and starting automatic transcription & AI summary…",
      );
      const title = field(data, "title");
      const subject = field(data, "subject");
      const minutes = Math.max(1, Number(field(data, "minutes") || "15"));
      const transcript = field(data, "transcript");
      await api(
        "/lesson",
        {
          title,
          subject,
          minutes,
          sourceType: "uploaded",
          uploadedVideoUrl: uploaded.videoUrl,
          segments: [
            {
              title: field(data, "segmentTitle") || title,
              transcript,
            },
          ],
        },
        session.token,
      );
      form.reset();
      notice(
        "Recorded session uploaded! AI transcription, 5-section summary, and draft assignment are being prepared.",
      );
      void refresh().catch(() => {});
    } catch (error) {
      notice(
        error instanceof Error
          ? error.message
          : "Could not publish uploaded video.",
      );
    } finally {
      setPublishing(false);
      setUploadStatus("");
    }
  };

  const publish = async (e: FormEvent<HTMLFormElement>) => {
    if (!session) return;
    e.preventDefault();
    if (publishing) return;
    const form = e.currentTarget;
    const data = new FormData(form);
    const segments = draft.map((range, i) => ({
      title: field(data, "segment" + i),
      startTime: Number(range.start),
      endTime: Number(range.end),
      transcript: field(data, "transcript" + i),
    }));
    setPublishing(true);
    try {
      await api(
        "/lesson",
        {
          title: field(data, "title"),
          subject: field(data, "subject"),
          videoUrl: field(data, "videoUrl"),
          audioSource: field(data, "audioSource"),
          segments,
        },
        session.token,
      );
      form.reset();
      setDraft(firstSegment());
      notice("Lesson published.");
      void refresh().catch(() => {});
    } catch (error) {
      notice(String(error));
    } finally {
      setPublishing(false);
    }
  };

  const deleteLesson = async (lesson: Pick<Lesson, "id" | "title">) => {
    if (!session) return;
    if (
      !window.confirm(
        'Delete "' +
          lesson.title +
          '" from ShikkhaBridge? Students will no longer be able to open this lesson.',
      )
    )
      return;
    setDeleting(lesson.id);
    try {
      await api("/lesson/" + lesson.id, undefined, session.token, "DELETE");
      deletedLessons.current.add(lesson.id);
      setOwned((previous) => previous.filter((item) => item.id !== lesson.id));
      notice("Lesson deleted.");
    } catch (error) {
      notice(
        error instanceof Error ? error.message : "Could not delete the lesson.",
      );
    } finally {
      setDeleting("");
    }
  };

  const retryPreparation = async (
    lesson: Pick<Lesson, "id">,
    index: number,
  ) => {
    if (!session) return;
    try {
      await api(
        "/lesson/" + lesson.id + "/prepare",
        { segment: index },
        session.token,
      );
      await refresh();
    } catch (error) {
      notice(String(error));
    }
  };

  const saveAudioSource = async (
    event: FormEvent<HTMLFormElement>,
    lesson: Pick<Lesson, "id">,
    index: number,
  ) => {
    if (!session) return;
    event.preventDefault();
    const form = event.currentTarget;
    const audioSource = field(new FormData(form), "audioSource");
    try {
      await api(
        "/lesson/" + lesson.id + "/audio-source",
        { segment: index, audioSource },
        session.token,
      );
      notice(
        audioSource
          ? "Source saved. Study materials will be prepared."
          : "Original media link removed.",
      );
      form.reset();
      await refresh();
    } catch (error) {
      notice(String(error));
    }
  };

  const saveCaptions = async (
    e: FormEvent<HTMLFormElement>,
    lesson: Pick<Lesson, "id">,
    index: number,
  ) => {
    if (!session) return;
    e.preventDefault();
    const transcript = field(new FormData(e.currentTarget), "transcript");
    try {
      await api(
        "/lesson/" + lesson.id + "/captions",
        { segment: index, transcript },
        session.token,
      );
      notice("Captions saved. Regenerating AI summary, quiz, and draft assignment…");
      void refresh().catch(() => {});
    } catch (error) {
      notice(String(error));
    }
  };

  return {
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
  };
}

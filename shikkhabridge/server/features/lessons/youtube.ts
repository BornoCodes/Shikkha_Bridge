import { BadRequestException } from "@nestjs/common";

function seconds(value: string | null) {
  if (!value) return 0;
  if (/^\d+$/.test(value)) return Number(value);
  const match = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(value);
  return match
    ? Number(match[1] || 0) * 3600 +
        Number(match[2] || 0) * 60 +
        Number(match[3] || 0)
    : 0;
}

export function youtubeVideo(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.port || url.username || url.password)
      throw Error();
    const host = url.hostname;
    const parts = url.pathname.split("/").filter(Boolean);
    const watchHosts = ["youtube.com", "www.youtube.com", "m.youtube.com"];
    let id: string | null = null;
    if (host === "youtu.be" && parts.length === 1) id = parts[0];
    else if (watchHosts.includes(host) && url.pathname === "/watch")
      id = url.searchParams.get("v");
    else if (
      parts.length === 2 &&
      ((watchHosts.includes(host) &&
        ["shorts", "live", "embed"].includes(parts[0])) ||
        (host === "www.youtube-nocookie.com" && parts[0] === "embed"))
    )
      id = parts[1];
    if (!id || !/^[A-Za-z0-9_-]{11}$/.test(id)) throw Error();
    const start = seconds(
      url.searchParams.get("start") ?? url.searchParams.get("t"),
    );
    const end = seconds(url.searchParams.get("end"));
    if (
      !Number.isSafeInteger(start) ||
      !Number.isSafeInteger(end) ||
      (end && end <= start)
    )
      throw Error();
    return {
      video: youtubeWatchUrl(id, start),
      youtubeId: id,
      start,
      ...(end ? { end } : {}),
    };
  } catch {
    throw new BadRequestException(
      "Use a valid HTTPS YouTube video link. If you set an end time, place it after the start.",
    );
  }
}

export function youtubeWatchUrl(id: string, start = 0) {
  const watch = new URL("https://www.youtube.com/watch");
  watch.searchParams.set("v", id);
  if (start) watch.searchParams.set("t", start + "s");
  return watch.href;
}

type StoredVideoSegment = {
  title: string;
  transcript: string;
  video?: string;
  youtubeId?: string;
  start?: number;
  end?: number;
  audioSource?: string | null;
};

type StoredVideoLesson = {
  youtubeId?: string;
  audioSource?: string;
};

export function playbackSegment(
  lesson: StoredVideoLesson,
  segment: StoredVideoSegment,
) {
  const youtubeId = lesson.youtubeId ?? segment.youtubeId;
  const audioSource =
    segment.audioSource === null
      ? undefined
      : (segment.audioSource ?? lesson.audioSource);
  return {
    ...segment,
    youtubeId,
    audioSource,
    video: lesson.youtubeId
      ? youtubeWatchUrl(lesson.youtubeId, segment.start)
      : segment.video,
  };
}

export function segmentRanges(
  segments: ReadonlyArray<Record<string, unknown>>,
) {
  let previousEnd = 0;
  return segments.map((segment, index) => {
    const start = segment.startTime;
    const end = segment.endTime;
    if (
      typeof start !== "number" ||
      typeof end !== "number" ||
      !Number.isSafeInteger(start) ||
      !Number.isSafeInteger(end) ||
      start < 0 ||
      end <= start
    )
      throw new BadRequestException(
        "Segment " +
          (index + 1) +
          " needs a nonnegative start and a later end in whole seconds.",
      );
    if (start < previousEnd)
      throw new BadRequestException(
        "Segment " +
          (index + 1) +
          " must start at or after the previous segment’s end.",
      );
    previousEnd = end;
    return { start, end };
  });
}

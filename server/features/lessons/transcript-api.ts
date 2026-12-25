import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from "@nestjs/common";
import { TranscriptApiCredential } from "./transcript-api-credential";
import { CaptionUnavailable } from "./youtube-captions";

type Cue = { start: number; duration: number; text: string };

const apiOrigin = "https://transcriptapi.com";
const validationVideo = "dQw4w9WgXcQ"; // TranscriptAPI's public documentation example.
const trackLifetime = 10 * 60_000;
const trackLimit = 8;

function isCue(value: unknown): value is Cue {
  if (!value || typeof value !== "object") return false;
  const cue = value as Partial<Cue>;
  return (
    typeof cue.text === "string" &&
    typeof cue.start === "number" &&
    Number.isFinite(cue.start) &&
    cue.start >= 0 &&
    typeof cue.duration === "number" &&
    Number.isFinite(cue.duration) &&
    cue.duration >= 0
  );
}

@Injectable()
export class TranscriptApi {
  private readonly tracks = new Map<string, { expires: number; cues: Cue[] }>();

  constructor(private readonly credential: TranscriptApiCredential) {}

  async status() {
    return {
      configured: await this.configured(),
      canSave: this.credential.canSave,
    };
  }

  async configured() {
    return Boolean(await this.credential.read());
  }

  async configure(input: unknown) {
    if (!this.credential.canSave)
      throw new ServiceUnavailableException(
        "Encrypted key storage is unavailable on this deployment.",
      );
    const key = typeof input === "string" ? input.trim() : "";
    if (!/^[A-Za-z0-9_-]{8,256}$/.test(key))
      throw new BadRequestException("Enter a valid TranscriptAPI key.");
    const validation = await this.request("/api/v2/youtube/info", key, {
      video_url: validationVideo,
    }).catch(() => {
      throw new ServiceUnavailableException(
        "TranscriptAPI could not be reached to verify the key. Try again.",
      );
    });
    if (validation.status === 401 || validation.status === 403)
      throw new BadRequestException("TranscriptAPI did not accept this key.");
    if (validation.status === 402)
      throw new BadRequestException(
        "TranscriptAPI requires active credits for this key.",
      );
    const verified =
      validation.ok &&
      (await validation
        .json()
        .then((result) => result?.video_id === validationVideo)
        .catch(() => false));
    if (!verified)
      throw new ServiceUnavailableException(
        "TranscriptAPI could not verify the key. Try again.",
      );
    await this.credential.save(key);
    this.tracks.clear();
    return { configured: true, canSave: true };
  }

  private request(path: string, key: string, params: Record<string, string>) {
    const url = new URL(path, apiOrigin);
    url.search = new URLSearchParams(params).toString();
    return fetch(url, {
      headers: { Authorization: "Bearer " + key },
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
  }

  async captionText(video: {
    youtubeId: string;
    start?: number;
    end?: number;
  }) {
    const cues = await this.track(video.youtubeId);
    const start = video.start ?? 0;
    const lines: string[] = [];
    let previous = "";
    let length = 0;
    for (const cue of cues) {
      if (video.end !== undefined && cue.start >= video.end) break;
      if (cue.start < start && cue.start + cue.duration <= start) continue;
      const text = cue.text.replace(/\s+/g, " ").trim();
      if (!text || text === previous) continue;
      const line = "[" + Math.floor(Math.max(cue.start, start)) + "s] " + text;
      length += line.length + (lines.length ? 1 : 0);
      if (length > 60000)
        throw new CaptionUnavailable(
          "Split this video into shorter time ranges to prepare its study materials.",
        );
      lines.push(line);
      previous = text;
    }
    if (!lines.length)
      throw new CaptionUnavailable(
        "No caption text falls within this segment’s time range.",
      );
    return lines.join("\n");
  }

  private async track(videoId: string) {
    const cached = this.tracks.get(videoId);
    if (cached && cached.expires > Date.now()) return cached.cues;
    this.tracks.delete(videoId);
    const key = await this.credential.read();
    if (!key) throw new CaptionUnavailable("TranscriptAPI is not configured.");

    const response = await this.request("/api/v2/youtube/transcript", key, {
      video_url: videoId,
      format: "json",
      include_timestamp: "true",
    }).catch(() => {
      throw new CaptionUnavailable(
        "TranscriptAPI could not be reached. Try preparing the segment again.",
      );
    });
    if (response.status === 404)
      throw new CaptionUnavailable(
        "TranscriptAPI found no accessible captions for this video. Add captions or the original media to prepare study materials.",
      );
    if (response.status === 401 || response.status === 403)
      throw new CaptionUnavailable(
        "Ask an administrator to check the TranscriptAPI key.",
      );
    if (response.status === 402)
      throw new CaptionUnavailable(
        "Ask an administrator to check the TranscriptAPI credits.",
      );
    if (!response.ok)
      throw new CaptionUnavailable(
        "TranscriptAPI is temporarily unavailable. Try preparing the segment again.",
      );
    const body = await response.text();
    if (body.length > 4_000_000)
      throw new CaptionUnavailable(
        "The caption track is too large to process.",
      );
    let result: { video_id?: unknown; transcript?: unknown } | null;
    try {
      result = JSON.parse(body);
    } catch {
      throw new CaptionUnavailable(
        "TranscriptAPI returned an invalid caption track. Try preparing the segment again.",
      );
    }
    const cues: unknown = result?.transcript;
    if (
      result?.video_id !== videoId ||
      !Array.isArray(cues) ||
      !cues.every(isCue)
    )
      throw new CaptionUnavailable(
        "TranscriptAPI returned an invalid caption track. Try preparing the segment again.",
      );
    if (!cues.length)
      throw new CaptionUnavailable(
        "TranscriptAPI found no accessible captions for this video. Add captions or the original media to prepare study materials.",
      );
    cues.sort((a, b) => a.start - b.start);
    if (this.tracks.size >= trackLimit) {
      const oldest = this.tracks.keys().next().value;
      if (oldest !== undefined) this.tracks.delete(oldest);
    }
    this.tracks.set(videoId, { cues, expires: Date.now() + trackLifetime });
    return cues;
  }
}

import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";
import { DataSource } from "typeorm";
import { Account } from "../accounts/accounts.model";
import { YouTubeConnection, YouTubeAuthorization } from "./lessons.model";

const callbackPath = "/api/youtube/callback";
const scope = "https://www.googleapis.com/auth/youtube.force-ssl";
const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");

export class CaptionUnavailable extends Error {}

function settings() {
  const client = process.env.YOUTUBE_CLIENT_ID;
  const secret = process.env.YOUTUBE_CLIENT_SECRET;
  const key = Buffer.from(process.env.YOUTUBE_TOKEN_KEY ?? "", "base64");
  const origin = process.env.PUBLIC_ORIGIN;
  if (!client || !secret || key.length !== 32 || !origin) return undefined;
  const base = new URL(origin);
  if (
    base.protocol !== "https:" &&
    !(
      base.protocol === "http:" &&
      ["localhost", "127.0.0.1"].includes(base.hostname)
    )
  )
    return undefined;
  return {
    client,
    secret,
    key,
    redirect: new URL(callbackPath, base).href,
    secure: base.protocol === "https:",
  };
}

function encrypt(value: string, key: Buffer, teacher: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(teacher));
  return Buffer.concat([
    iv,
    cipher.update(value),
    cipher.final(),
    cipher.getAuthTag(),
  ]).toString("base64");
}
function decrypt(value: string, key: Buffer, teacher: string) {
  const data = Buffer.from(value, "base64");
  const decipher = createDecipheriv("aes-256-gcm", key, data.subarray(0, 12));
  decipher.setAAD(Buffer.from(teacher));
  decipher.setAuthTag(data.subarray(-16));
  return Buffer.concat([
    decipher.update(data.subarray(12, -16)),
    decipher.final(),
  ]).toString();
}

type CaptionTrack = {
  id: string;
  snippet?: { trackKind?: string; isDraft?: boolean; status?: string };
};

@Injectable()
export class YouTubeCaptions {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  async status(teacher: string) {
    const configured = Boolean(settings());
    return {
      configured,
      connected:
        configured &&
        (await this.db.getRepository(YouTubeConnection).existsBy({ teacher })),
    };
  }

  async authorize(account: Account) {
    const config = settings();
    if (!config)
      throw new ServiceUnavailableException(
        "YouTube connection is not configured for this workspace.",
      );
    const state = randomBytes(32).toString("base64url");
    const browser = randomBytes(32).toString("base64url");
    const verifier = randomBytes(48).toString("base64url");
    const repo = this.db.getRepository(YouTubeAuthorization);
    await repo
      .createQueryBuilder()
      .delete()
      .where("teacher = :teacher OR expires < :now", {
        teacher: account.id,
        now: new Date(),
      })
      .execute();
    await repo.insert({
      state: digest(state),
      teacher: account.id,
      browser: digest(browser),
      verifier,
      expires: new Date(Date.now() + 600_000),
    });
    const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    url.search = new URLSearchParams({
      client_id: config.client,
      redirect_uri: config.redirect,
      response_type: "code",
      scope,
      state,
      access_type: "offline",
      prompt: "consent",
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
      code_challenge_method: "S256",
    }).toString();
    return {
      url: url.href,
      cookie:
        "sb_youtube=" +
        browser +
        "; Path=" +
        callbackPath +
        "; HttpOnly; SameSite=Lax; Max-Age=600" +
        (config.secure ? "; Secure" : ""),
    };
  }

  async connect(state: string, code: string, cookies: string) {
    const config = settings();
    const browser = /(?:^|;\s*)sb_youtube=([A-Za-z0-9_-]{43})(?:;|$)/.exec(
      cookies,
    )?.[1];
    if (
      !config ||
      !browser ||
      !/^[A-Za-z0-9_-]{43}$/.test(state) ||
      !code ||
      code.length > 2048
    )
      throw new BadRequestException(
        "The YouTube connection request expired. Try connecting again.",
      );
    const repo = this.db.getRepository(YouTubeAuthorization);
    const request = await repo.findOneBy({
      state: digest(state),
      browser: digest(browser),
    });
    if (
      !request ||
      request.expires.getTime() < Date.now() ||
      !(await repo.delete({ state: request.state, browser: request.browser }))
        .affected
    )
      throw new BadRequestException(
        "The YouTube connection request expired. Try connecting again.",
      );
    const approved = await this.db
      .getRepository(Account)
      .existsBy({ id: request.teacher, role: "teacher", approved: true });
    if (!approved)
      throw new BadRequestException("An approved teacher account is required.");
    const tokens = await this.token({
      grant_type: "authorization_code",
      code,
      redirect_uri: config.redirect,
      code_verifier: request.verifier,
    });
    if (
      typeof tokens.refresh_token !== "string" ||
      (typeof tokens.scope === "string" &&
        !tokens.scope.split(" ").includes(scope))
    )
      throw new BadRequestException(
        "YouTube captions access was not granted. Connect again and approve the requested access.",
      );
    await this.db.getRepository(YouTubeConnection).upsert(
      {
        teacher: request.teacher,
        encryptedRefreshToken: encrypt(
          tokens.refresh_token,
          config.key,
          request.teacher,
        ),
      },
      ["teacher"],
    );
    return request.teacher;
  }

  async disconnect(teacher: string) {
    const repo = this.db.getRepository(YouTubeConnection);
    // Remove the local grant first so queued jobs can no longer use it.
    await repo.delete(teacher);
    return { connected: false };
  }

  private async token(fields: Record<string, string>) {
    const config = settings();
    if (!config)
      throw new CaptionUnavailable(
        "Ask an administrator to configure the YouTube connection.",
      );
    const response = await fetch(
      process.env.YOUTUBE_TOKEN_URL || "https://oauth2.googleapis.com/token",
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          ...fields,
          client_id: config.client,
          client_secret: config.secret,
        }),
        signal: AbortSignal.timeout(15000),
        redirect: "error",
      },
    );
    const data = await response.json();
    if (data.error === "invalid_grant")
      throw new CaptionUnavailable(
        "Reconnect the teacher’s YouTube channel to refresh its access.",
      );
    if (!response.ok)
      throw new Error("YouTube authorization could not be verified.");
    return data;
  }

  async captionText(
    teacher: string,
    video: { youtubeId: string; start?: number; end?: number },
  ) {
    const config = settings();
    if (!config)
      throw new CaptionUnavailable(
        "Ask an administrator to configure the YouTube connection.",
      );
    const connection = await this.db
      .getRepository(YouTubeConnection)
      .findOneBy({ teacher });
    if (!connection)
      throw new CaptionUnavailable(
        "Connect a YouTube channel from Publish Lesson to prepare this segment.",
      );
    let refresh: string;
    try {
      refresh = decrypt(connection.encryptedRefreshToken, config.key, teacher);
    } catch {
      throw new CaptionUnavailable("Reconnect the teacher’s YouTube channel.");
    }
    const token = await this.token({
      grant_type: "refresh_token",
      refresh_token: refresh,
    });
    if (typeof token.access_token !== "string")
      throw new Error("YouTube did not issue an access token.");
    const origin =
      process.env.YOUTUBE_API_ORIGIN || "https://www.googleapis.com";
    const request = (path: string) =>
      fetch(new URL(path, origin), {
        headers: { Authorization: "Bearer " + token.access_token },
        signal: AbortSignal.timeout(15000),
        redirect: "error",
      });
    const listing = await request(
      "/youtube/v3/captions?" +
        new URLSearchParams({ part: "snippet", videoId: video.youtubeId }),
    );
    if ([403, 404].includes(listing.status))
      throw new CaptionUnavailable(
        "Use a video managed by the connected channel with captions available in YouTube Studio.",
      );
    if (!listing.ok)
      throw new Error(
        "The YouTube captions service could not list caption tracks.",
      );
    const tracks: CaptionTrack[] = (await listing.json()).items ?? [];
    const serving = tracks.filter(
      (track) =>
        typeof track.id === "string" &&
        !track.snippet?.isDraft &&
        (!track.snippet?.status || track.snippet.status === "serving") &&
        track.snippet?.trackKind !== "forced",
    );
    serving.sort(
      (a, b) =>
        Number(a.snippet?.trackKind === "ASR") -
        Number(b.snippet?.trackKind === "ASR"),
    );
    if (!serving.length)
      throw new CaptionUnavailable(
        "YouTube has no ready caption track for this video. Retry after captions are available.",
      );
    for (const track of serving.slice(0, 3)) {
      const captions = await request(
        "/youtube/v3/captions/" + encodeURIComponent(track.id) + "?tfmt=vtt",
      );
      if ([403, 404].includes(captions.status)) continue;
      if (!captions.ok)
        throw new Error(
          "The YouTube captions service could not download the track.",
        );
      return vttTranscript(await captions.text(), video.start ?? 0, video.end);
    }
    throw new CaptionUnavailable(
      "YouTube did not allow downloading these captions. Check channel permissions and the caption track in YouTube Studio.",
    );
  }
}

export function vttTranscript(vtt: string, start: number, end?: number) {
  if (vtt.length > 4_000_000)
    throw new CaptionUnavailable("The caption track is too large to process.");
  const lines: string[] = [];
  let previous = "";
  const time = (value: string) =>
    value.split(":").reduce((sum, part) => sum * 60 + Number(part), 0);
  for (const block of vtt.replace(/\r\n?/g, "\n").split(/\n\s*\n/)) {
    const rows = block.split("\n");
    const cue = rows.findIndex((row) => row.includes("-->"));
    if (cue < 0) continue;
    const match =
      /^\s*((?:\d+:)?\d{2}:\d{2}\.\d{3})\s+-->\s+((?:\d+:)?\d{2}:\d{2}\.\d{3})/.exec(
        rows[cue],
      );
    if (!match) continue;
    const from = time(match[1]),
      to = time(match[2]);
    if (to <= start || (end !== undefined && from >= end)) continue;
    const text = rows
      .slice(cue + 1)
      .join(" ")
      .replace(/<[^>]*>/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .replace(
        /&(amp|lt|gt|quot|apos|nbsp);/g,
        (_, entity: string) =>
          ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " })[
            entity
          ] ?? "",
      );
    if (!text || text === previous) continue;
    previous = text;
    lines.push("[" + Math.floor(Math.max(from, start)) + "s] " + text);
  }
  const transcript = lines.join("\n");
  if (!transcript)
    throw new CaptionUnavailable(
      "No caption text falls within this segment’s time range.",
    );
  if (transcript.length > 60000)
    throw new CaptionUnavailable(
      "Split this video into shorter time ranges to prepare its study materials.",
    );
  return transcript;
}

import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Headers,
  NotFoundException,
  Param,
  PayloadTooLargeException,
  Post,
  Req,
  Res,
} from "@nestjs/common";
import type { IncomingMessage, ServerResponse } from "node:http";
import { randomUUID } from "node:crypto";
import { createReadStream, createWriteStream, existsSync, statSync } from "node:fs";
import { mkdir, unlink } from "node:fs/promises";
import path from "node:path";
import { AuthService } from "../accounts/accounts.service";
import { LessonsService } from "./lessons.service";
import {
  LessonMaterials,
  SAFE_VIDEO_FILENAME,
  UPLOADED_VIDEO_PREFIX,
  UPLOAD_VIDEO_DIR,
} from "./lesson-materials";
import { str } from "../../shared/fields";

const MAX_VIDEO_BYTES = 100 * 1024 * 1024;
const ALLOWED_EXTS = new Set([".mp4", ".webm", ".mov", ".m4v", ".mp3", ".wav", ".m4a"]);
const MIME_BY_EXT: Record<string, string> = {
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".m4v": "video/mp4",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".m4a": "audio/mp4",
};

@Controller("api")
export class LessonsController {
  constructor(
    private readonly authService: AuthService,
    private readonly service: LessonsService,
    private readonly materials: LessonMaterials,
  ) {}

  @Get("lessons") courses() {
    return this.service.courses();
  }

  @Get("lessons/owned")
  @Header("Cache-Control", "no-store")
  async ownLessons(@Headers("authorization") auth?: string) {
    return this.service.ownLessons(
      await this.authService.auth(auth, "teacher"),
    );
  }

  /** Feature 4: Upload a recorded educational session video (up to 100 MB). */
  @Post("lesson/upload-video")
  async uploadVideo(
    @Req() req: IncomingMessage,
    @Headers("authorization") auth?: string,
    @Headers("x-file-name") rawName?: string,
  ) {
    await this.authService.auth(auth, "teacher");
    const originalName = decodeURIComponent(String(rawName || "session.mp4")).slice(0, 180);
    const ext = path.extname(originalName).toLowerCase();
    if (!ALLOWED_EXTS.has(ext)) {
      throw new BadRequestException(
        "Upload an MP4, WebM, MOV, M4V, MP3, WAV, or M4A recorded session file.",
      );
    }

    await mkdir(UPLOAD_VIDEO_DIR, { recursive: true });
    const filename = `${randomUUID()}${ext}`;
    const targetPath = path.join(UPLOAD_VIDEO_DIR, filename);

    let received = 0;
    try {
      await new Promise<void>((resolve, reject) => {
        const out = createWriteStream(targetPath);
        let settled = false;
        const fail = (err: Error) => {
          if (settled) return;
          settled = true;
          out.destroy();
          reject(err);
        };
        req.on("data", (chunk: Buffer) => {
          received += chunk.length;
          if (received > MAX_VIDEO_BYTES) {
            fail(
              new PayloadTooLargeException(
                "Recorded video file must be 100 MB or smaller.",
              ),
            );
            req.resume();
            return;
          }
          if (!out.write(chunk)) {
            req.pause();
            out.once("drain", () => req.resume());
          }
        });
        req.on("end", () => {
          if (settled) return;
          out.end(() => {
            if (!settled) {
              settled = true;
              resolve();
            }
          });
        });
        req.on("error", (err: Error) => fail(err));
        out.on("error", (err: Error) => fail(err));
      });
    } catch (error) {
      await unlink(targetPath).catch(() => {});
      throw error;
    }

    if (received === 0) {
      await unlink(targetPath).catch(() => {});
      throw new BadRequestException("Uploaded video file is empty.");
    }

    return {
      videoUrl: `${UPLOADED_VIDEO_PREFIX}${filename}`,
      filename,
      originalName,
      size: received,
    };
  }

  /** Stream uploaded recorded videos with HTTP Range support for smooth seeking. */
  @Get("media/videos/:filename")
  streamVideo(
    @Param("filename") filename: string,
    @Req() req: IncomingMessage,
    @Res() res: ServerResponse,
  ) {
    if (!SAFE_VIDEO_FILENAME.test(filename)) {
      throw new NotFoundException("Video not found.");
    }
    const filePath = path.join(UPLOAD_VIDEO_DIR, filename);
    if (!existsSync(filePath)) {
      throw new NotFoundException("Video not found.");
    }
    const stat = statSync(filePath);
    const total = stat.size;
    const ext = path.extname(filename).toLowerCase();
    const contentType = MIME_BY_EXT[ext] || "application/octet-stream";
    const range = req.headers.range;

    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (match) {
        const start = match[1] ? Number(match[1]) : 0;
        const end = match[2] ? Math.min(total - 1, Number(match[2])) : total - 1;
        if (start >= 0 && start <= end && end < total) {
          res.statusCode = 206;
          res.setHeader("Content-Range", `bytes ${start}-${end}/${total}`);
          res.setHeader("Accept-Ranges", "bytes");
          res.setHeader("Content-Length", String(end - start + 1));
          res.setHeader("Content-Type", contentType);
          createReadStream(filePath, { start, end }).pipe(res);
          return;
        }
      }
    }

    res.statusCode = 200;
    res.setHeader("Accept-Ranges", "bytes");
    res.setHeader("Content-Length", String(total));
    res.setHeader("Content-Type", contentType);
    createReadStream(filePath).pipe(res);
  }

  @Delete("lesson/:id")
  async deleteLesson(
    @Param("id") id: string,
    @Headers("authorization") auth?: string,
  ) {
    return this.service.deleteLesson(
      await this.authService.auth(auth, "teacher"),
      str(id, 40),
    );
  }

  @Post("lesson/:id/prepare")
  async prepareLesson(
    @Param("id") id: string,
    @Body() input: Record<string, unknown>,
    @Headers("authorization") auth?: string,
  ) {
    return this.materials.retry(
      (await this.authService.auth(auth, "teacher")).id,
      id,
      Number(input.segment),
    );
  }

  @Post("lesson/:id/audio-source")
  async audioSource(
    @Param("id") id: string,
    @Body() input: Record<string, unknown>,
    @Headers("authorization") auth?: string,
  ) {
    return this.service.updateAudioSource(
      await this.authService.auth(auth, "teacher"),
      id,
      input,
    );
  }

  @Post("lesson/:id/captions") async captions(
    @Param("id") id: string,
    @Body() input: Record<string, unknown>,
    @Headers("authorization") auth?: string,
  ) {
    return this.service.updateTranscript(
      await this.authService.auth(auth, "teacher"),
      id,
      input,
    );
  }

  @Post("lesson/report") async reportCourse(
    @Body() input: Record<string, unknown>,
    @Headers("authorization") auth?: string,
  ) {
    await this.authService.auth(auth);
    return this.service.reportCourse(str(input.id, 40));
  }

  @Post("lesson") async publish(
    @Body() input: object,
    @Headers("authorization") auth?: string,
  ) {
    return this.service.publish(
      await this.authService.auth(auth, "teacher"),
      input,
    );
  }

  @Post("lesson/:id/transcript") async transcript(
    @Param("id") id: string,
    @Body() input: Record<string, unknown>,
    @Headers("authorization") auth?: string,
  ) {
    await this.authService.auth(auth, "student");
    return this.service.transcript(id, Number(input.segment));
  }
}

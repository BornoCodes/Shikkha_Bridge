import {
  BadRequestException,
  Injectable,
  HttpException,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { DataSource, EntityManager, In, IsNull, LessThan } from "typeorm";
import {
  Course,
  PreparedQuestion,
  SegmentMaterials,
  StructuredSummary,
} from "./lessons.model";
import {
  AssignmentQuestion,
  LessonAssignment,
} from "../study/assignment.model";
import { studyRequest, transcribeUploadedFile } from "../study/study-client";
import { CaptionUnavailable, YouTubeCaptions } from "./youtube-captions";
import { TranscriptApi } from "./transcript-api";
import { playbackSegment } from "./youtube";

export const UPLOAD_VIDEO_DIR = path.resolve(process.cwd(), "uploads", "videos");
export const UPLOADED_VIDEO_PREFIX = "/api/media/videos/";
export const SAFE_VIDEO_FILENAME =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(mp4|webm|mov|m4v|mp3|wav|m4a)$/i;

function validQuestion(value: unknown): value is PreparedQuestion {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<PreparedQuestion>;
  return (
    typeof item.prompt === "string" &&
    Boolean(item.prompt.trim()) &&
    Array.isArray(item.options) &&
    item.options.length === 4 &&
    item.options.every(
      (option) => typeof option === "string" && Boolean(option.trim()),
    ) &&
    new Set(item.options).size === 4 &&
    typeof item.correct === "number" &&
    Number.isInteger(item.correct) &&
    item.correct >= 0 &&
    item.correct < 4 &&
    typeof item.explanation === "string" &&
    typeof item.timestamp === "number" &&
    Number.isInteger(item.timestamp) &&
    item.timestamp >= 0
  );
}

function isUploadedVideoPath(video?: string): video is string {
  if (!video || !video.startsWith(UPLOADED_VIDEO_PREFIX)) return false;
  const filename = video.slice(UPLOADED_VIDEO_PREFIX.length);
  return SAFE_VIDEO_FILENAME.test(filename);
}

@Injectable()
export class LessonMaterials implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setTimeout>;
  private closed = false;
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly captions: YouTubeCaptions,
    private readonly transcriptApi: TranscriptApi,
  ) {}

  async onModuleInit() {
    await this.db
      .getRepository(SegmentMaterials)
      .update(
        { status: "ready", summary: IsNull() },
        { status: "queued", message: null },
      );
    this.schedule();
  }
  onModuleDestroy() {
    this.closed = true;
    clearTimeout(this.timer);
  }

  private schedule() {
    if (!this.closed)
      this.timer = setTimeout(async () => {
        try {
          await this.processNext();
        } catch {
          /* Storage failures leave jobs available for the next pass. */
        } finally {
          this.schedule();
        }
      }, 1800);
  }

  async queue(
    manager: EntityManager,
    course: Course,
    segment: number,
    force = false,
  ) {
    const raw = course.data.segments[segment];
    if (!raw) return;
    const isYouTube = Boolean(playbackSegment(course.data, raw).youtubeId);
    const isUploaded = isUploadedVideoPath(raw.video || course.data.uploadedVideoUrl);
    if (!isYouTube && !isUploaded) return;

    const id = course.id + ":" + segment;
    const repo = manager.getRepository(SegmentMaterials);
    const values = {
      id,
      course: course.id,
      segment,
      status: "queued" as const,
      message: null,
      lease: null,
      leaseUntil: null,
      transcript: null,
      notes: null,
      summary: null,
      structuredSummary: null,
      quiz: null,
    };
    if (force) await repo.upsert(values, ["id"]);
    else
      await repo
        .createQueryBuilder()
        .insert()
        .values(values)
        .orIgnore()
        .execute();
  }

  async cancel(manager: EntityManager, lessonId: string) {
    await manager.getRepository(SegmentMaterials).update(
      { course: lessonId, status: In(["queued", "processing"]) },
      {
        status: "failed",
        message: "Lesson deleted.",
        lease: null,
        leaseUntil: null,
      },
    );
  }

  async resumeTeacher(teacher: string) {
    const courses = await this.db
      .getRepository(Course)
      .createQueryBuilder("course")
      .where(
        "course.removed = false AND JSON_UNQUOTE(JSON_EXTRACT(course.data, '$.owner')) = :teacher",
        { teacher },
      )
      .getMany();
    for (const course of courses) {
      const repo = this.db.getRepository(SegmentMaterials);
      await repo.update(
        { course: course.id, status: "blocked" },
        { status: "queued", message: null },
      );
      for (let i = 0; i < course.data.segments.length; i++)
        await this.queue(this.db.manager, course, i);
    }
  }

  async retry(teacher: string, id: string, segment: number) {
    if (!Number.isInteger(segment) || segment < 0)
      throw new BadRequestException("Choose a valid segment.");
    return this.db.transaction(async (manager) => {
      const course = await manager.getRepository(Course).findOne({
        where: { id, removed: false },
        lock: { mode: "pessimistic_write" },
      });
      const raw = course?.data.segments?.[segment];
      const supported =
        raw &&
        (Boolean(playbackSegment(course!.data, raw).youtubeId) ||
          isUploadedVideoPath(raw.video || course!.data.uploadedVideoUrl));
      if (!course || course.data.owner !== teacher || !supported)
        throw new NotFoundException("Your video segment could not be found.");
      const repo = manager.getRepository(SegmentMaterials);
      await this.queue(manager, course, segment);
      await repo.update(
        { id: id + ":" + segment, status: In(["blocked", "failed"]) },
        { status: "queued", message: null },
      );
      return { ok: true };
    });
  }

  async decorate(courses: Course[], teacherView = false) {
    if (!courses.length) return [];
    const jobs = await this.db
      .getRepository(SegmentMaterials)
      .findBy({ course: In(courses.map((course) => course.id)) });
    const materials = new Map(jobs.map((job) => [job.id, job]));
    return courses.map((course) => {
      const { owner, segments, audioSource, ...lesson } = course.data;
      return {
        id: course.id,
        ...lesson,
        segments: (
          segments as Array<Parameters<typeof playbackSegment>[1]>
        ).map((segment, index) => {
          const job = materials.get(course.id + ":" + index);
          const { audioSource, ...visible } = playbackSegment(
            course.data,
            segment,
          );
          const source = teacherView
            ? { hasAudioSource: Boolean(audioSource) }
            : {};
          if (!job) return { ...visible, ...source };
          return {
            ...visible,
            ...source,
            transcript:
              segment.transcript || (!teacherView && job.transcript) || "",
            preparation: job.status,
            ...(job.status === "ready" && job.structuredSummary
              ? { structuredSummary: job.structuredSummary }
              : {}),
            ...(job.status === "ready" && job.quiz
              ? { quizAvailable: job.quiz.length > 0 }
              : {}),
            ...(teacherView && job.message
              ? { preparationMessage: job.message }
              : {}),
          };
        }),
      };
    });
  }

  imported(id: string, segment: number) {
    return this.db
      .getRepository(SegmentMaterials)
      .findOneBy({ id: id + ":" + segment });
  }

  ready(id: string, segment: number) {
    return this.db
      .getRepository(SegmentMaterials)
      .findOneBy({ id: id + ":" + segment, status: "ready" });
  }

  private async transcriptFromSource(
    teacher: string,
    video: {
      youtubeId?: string;
      uploadedVideo?: string;
      audioSource?: string;
      start?: number;
      end?: number;
    },
  ): Promise<string> {
    // Uploaded recorded session video: transcribe directly from saved file via AI service.
    if (video.uploadedVideo && isUploadedVideoPath(video.uploadedVideo)) {
      const filename = video.uploadedVideo.slice(UPLOADED_VIDEO_PREFIX.length);
      const filePath = path.join(UPLOAD_VIDEO_DIR, filename);
      try {
        const result = await transcribeUploadedFile(
          filePath,
          filename,
          video.start,
          video.end,
        );
        if (typeof result.text !== "string" || !result.text.trim()) {
          throw new CaptionUnavailable(
            "No speech was detected in this uploaded video. You can add manual captions.",
          );
        }
        return result.text.slice(0, 60000);
      } catch (error) {
        if (error instanceof CaptionUnavailable) throw error;
        if (
          error instanceof HttpException &&
          [400, 413, 422, 503].includes(error.getStatus())
        ) {
          throw new CaptionUnavailable(error.message);
        }
        throw error;
      }
    }

    let missing: CaptionUnavailable = new CaptionUnavailable(
      "Captions could not be loaded automatically.",
    );
    if (video.youtubeId) {
      const ytVideo = { ...video, youtubeId: video.youtubeId };
      try {
        return await this.captions.captionText(teacher, ytVideo);
      } catch (error) {
        if (!(error instanceof CaptionUnavailable)) throw error;
        missing = error;
      }
      if (await this.transcriptApi.configured()) {
        try {
          return await this.transcriptApi.captionText(ytVideo);
        } catch (error) {
          if (!(error instanceof CaptionUnavailable)) throw error;
          missing = error;
        }
      }
    }
    if (!video.audioSource) throw missing;

    try {
      const result = await studyRequest("transcribe", {
        video: video.audioSource,
        start: video.start,
        end: video.end,
      });
      if (typeof result.text !== "string" || !result.text.trim())
        throw new CaptionUnavailable(
          "No speech was detected in the source for this segment.",
        );
      if (result.text.length > 60000)
        throw new CaptionUnavailable(
          "Split the source into shorter segments to prepare study materials.",
        );
      return result.text;
    } catch (error) {
      if (
        error instanceof HttpException &&
        [400, 503].includes(error.getStatus())
      )
        throw new CaptionUnavailable(error.message);
      throw error;
    }
  }

  /** Feature 5: Auto-generate a draft AI assignment once a course's segments are ready. */
  private async autoCreateDraftAssignment(course: Course) {
    try {
      const assignmentRepo = this.db.getRepository(LessonAssignment);
      const existing = await assignmentRepo.findOneBy({ courseId: course.id });
      if (existing) return;

      const mats = await this.db
        .getRepository(SegmentMaterials)
        .findBy({ course: course.id });
      const totalSegments = Array.isArray(course.data.segments)
        ? course.data.segments.length
        : 0;
      if (!totalSegments || mats.filter((m) => m.status === "ready").length < totalSegments) {
        return;
      }

      const transcripts = mats
        .sort((a, b) => a.segment - b.segment)
        .map((m) => m.transcript || "")
        .filter(Boolean)
        .join("\n\n")
        .slice(0, 55000);
      const summaries = mats
        .sort((a, b) => a.segment - b.segment)
        .map((m) => m.summary || m.structuredSummary?.text || "")
        .filter(Boolean)
        .join("\n\n")
        .slice(0, 14000);
      if (!transcripts) return;

      const generated = (await studyRequest("assignment-structured", {
        transcript: transcripts,
        summary: summaries,
        title: String(course.data.title || "Session Assignment"),
      })) as AssignmentQuestion[];

      if (!Array.isArray(generated) || !generated.length) return;
      const totalMarks = generated.reduce((s, q) => s + (q.marks || 1), 0);
      const objectiveMarks = generated
        .filter((q) => q.type === "mcq" || q.type === "true_false")
        .reduce((s, q) => s + (q.marks || 1), 0);

      await assignmentRepo.save({
        courseId: course.id,
        teacherId: String(course.data.owner),
        teacherName: String(course.data.teacher || "Teacher"),
        title: `${course.data.title} — Session Assignment`,
        subject: String(course.data.subject || "General"),
        status: "draft",
        questions: generated,
        totalMarks,
        objectiveMarks,
        approvedAt: null,
      });
    } catch {
      /* Teacher can also generate the assignment manually anytime from Review Assignments. */
    }
  }

  private async processNext() {
    const repo = this.db.getRepository(SegmentMaterials);
    const now = new Date();
    const next = await repo.findOne({
      where: [
        { status: "queued" },
        { status: "processing", leaseUntil: LessThan(now) },
      ],
      order: { id: "ASC" },
    });
    if (!next) return;
    const lease = randomUUID();
    const won = await repo.update(
      next.status === "queued"
        ? { id: next.id, status: "queued" }
        : { id: next.id, status: "processing", leaseUntil: LessThan(now) },
      {
        status: "processing",
        lease,
        leaseUntil: new Date(now.getTime() + 300_000),
      },
    );
    if (!won.affected) return;
    const finish = (values: Partial<SegmentMaterials>) =>
      repo.update(
        { id: next.id, lease, status: "processing" },
        { ...values, lease: null, leaseUntil: null },
      );
    try {
      const course = await this.db
        .getRepository(Course)
        .findOneBy({ id: next.course, removed: false });
      const stored = course?.data.segments?.[next.segment];
      const video =
        course && stored ? playbackSegment(course.data, stored) : undefined;
      const uploadedVideo =
        stored?.video && isUploadedVideoPath(stored.video)
          ? stored.video
          : course?.data.uploadedVideoUrl &&
              isUploadedVideoPath(course.data.uploadedVideoUrl)
            ? course.data.uploadedVideoUrl
            : undefined;
      if (!course?.data.owner || (!video?.youtubeId && !uploadedVideo)) {
        await finish({
          status: "failed",
          message: "This lesson segment is no longer available.",
        });
        return;
      }
      const transcript =
        stored.transcript ||
        next.transcript ||
        (await this.transcriptFromSource(course.data.owner, {
          ...video,
          uploadedVideo,
        }));
      const saved = await repo.update(
        { id: next.id, lease, status: "processing" },
        { transcript },
      );
      if (!saved.affected) return;
      const input = { transcript, title: stored.title || course.data.title };
      const [notes, structuredSummary, quiz] = await Promise.all([
        studyRequest("notes", input),
        studyRequest("summary-structured", input) as Promise<StructuredSummary>,
        studyRequest("quiz", input),
      ]);
      const summaryText =
        structuredSummary?.text || structuredSummary?.sessionOverview || "";
      if (
        !Array.isArray(notes) ||
        !notes.length ||
        notes.some((note) => typeof note !== "string") ||
        !summaryText.trim() ||
        !Array.isArray(quiz) ||
        ![0, 4].includes(quiz.length) ||
        !quiz.every(validQuestion)
      )
        throw new Error("Study materials were incomplete.");
      await finish({
        status: "ready",
        transcript,
        notes,
        summary: summaryText,
        structuredSummary,
        quiz,
        message: null,
      });
      await this.autoCreateDraftAssignment(course);
    } catch (error) {
      await finish(
        error instanceof CaptionUnavailable
          ? { status: "blocked", message: error.message }
          : {
              status: "failed",
              message: "The study materials could not be prepared. Try again.",
            },
      );
    }
  }
}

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
import { DataSource, EntityManager, In, IsNull, LessThan } from "typeorm";
import { Course, PreparedQuestion, SegmentMaterials } from "./lessons.model";
import { studyRequest } from "../study/study-client";
import { CaptionUnavailable, YouTubeCaptions } from "./youtube-captions";
import { TranscriptApi } from "./transcript-api";
import { playbackSegment } from "./youtube";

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
    // The new summary identifies current packs. Older packs can be rebuilt
    // from already stored captions without another provider request.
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
    const video = course.data.segments[segment];
    if (!video || !playbackSegment(course.data, video).youtubeId) return;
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
      if (
        !course ||
        course.data.owner !== teacher ||
        !course.data.segments[segment] ||
        !playbackSegment(course.data, course.data.segments[segment]).youtubeId
      )
        throw new NotFoundException("Your video segment could not be found.");
      const repo = manager.getRepository(SegmentMaterials);
      // A repeated click must not restart active processing or replace a ready pack.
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
      youtubeId: string;
      audioSource?: string;
      start?: number;
      end?: number;
    },
  ): Promise<string> {
    let missing: CaptionUnavailable;
    try {
      return await this.captions.captionText(teacher, video);
    } catch (error) {
      if (!(error instanceof CaptionUnavailable)) throw error;
      missing = error;
    }
    if (await this.transcriptApi.configured()) {
      try {
        return await this.transcriptApi.captionText(video);
      } catch (error) {
        if (!(error instanceof CaptionUnavailable)) throw error;
        missing = error;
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
      if (!course?.data.owner || !video?.youtubeId) {
        await finish({
          status: "failed",
          message: "This lesson segment is no longer available.",
        });
        return;
      }
      const transcript =
        video.transcript ||
        next.transcript ||
        (await this.transcriptFromSource(course.data.owner, {
          ...video,
          youtubeId: video.youtubeId,
        }));
      // Save a successful caption import even when study generation needs a retry.
      const saved = await repo.update(
        { id: next.id, lease, status: "processing" },
        { transcript },
      );
      if (!saved.affected) return;
      const input = { transcript, title: video.title };
      const [notes, summary, quiz] = await Promise.all([
        studyRequest("notes", input),
        studyRequest("summary", input),
        studyRequest("quiz", input),
      ]);
      if (
        !Array.isArray(notes) ||
        !notes.length ||
        notes.some((note) => typeof note !== "string") ||
        typeof summary !== "string" ||
        !summary.trim() ||
        !Array.isArray(quiz) ||
        ![0, 4].includes(quiz.length) ||
        !quiz.every(validQuestion)
      )
        throw new Error("Study materials were incomplete.");
      await finish({
        status: "ready",
        transcript,
        notes,
        summary,
        quiz,
        message: null,
      });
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

import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import { DataSource } from "typeorm";
import { Account } from "../accounts/accounts.model";
import { Course, LessonTranscript } from "./lessons.model";
import { Report } from "../moderation/moderation.model";
import {
  playbackSegment,
  segmentRanges,
  youtubeVideo,
  youtubeWatchUrl,
} from "./youtube";
import { mediaSource } from "./media-source";
import { studyRequest } from "../study/study-client";
import { LessonMaterials } from "./lesson-materials";

import { str } from "../../shared/fields";

@Injectable()
export class LessonsService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly materials: LessonMaterials,
  ) {}
  async reportCourse(id: string) {
    return this.db.transaction(async (manager) => {
      const course = await manager.getRepository(Course).findOne({
        where: { id, removed: false },
        lock: { mode: "pessimistic_read" },
      });
      if (!course)
        throw new NotFoundException(
          "This lesson is unavailable for reporting.",
        );
      await manager
        .getRepository(Report)
        .upsert({ id, title: course.data.title, kind: "lesson" }, ["id"]);
      return { ok: true };
    });
  }
  async deleteLesson(account: Account, id: string) {
    return this.db.transaction(async (manager) => {
      const courses = manager.getRepository(Course);
      const course = await courses.findOne({
        where: { id },
        lock: { mode: "pessimistic_write" },
      });
      if (!course || course.data.owner !== account.id)
        throw new NotFoundException("Your lesson could not be found.");
      if (course.removed) return { ok: true };

      await courses.update(id, { removed: true });
      await manager.getRepository(Report).delete(id);
      await this.materials.cancel(manager, id);
      return { ok: true };
    });
  }
  async courses() {
    const courses = await this.db
      .getRepository(Course)
      .findBy({ removed: false });
    return this.materials.decorate(courses);
  }
  async publish(account: Account, input: Record<string, any>) {
    if (
      !Array.isArray(input.segments) ||
      input.segments.length < 1 ||
      input.segments.length > 12
    )
      throw new BadRequestException("Provide one to twelve segments.");
    if (
      input.segments.some(
        (segment: unknown) =>
          !segment || typeof segment !== "object" || Array.isArray(segment),
      )
    )
      throw new BadRequestException(
        "Each segment must include its lesson details.",
      );

    // New lessons store the source once. Accept older clients that send a video URL on each segment.
    const source =
      input.videoUrl === undefined
        ? undefined
        : youtubeVideo(str(input.videoUrl, 1000));
    const ranges = source ? segmentRanges(input.segments) : undefined;
    const segments = input.segments.map(
      (segment: Record<string, unknown>, index: number) => ({
        title: str(segment.title, 120),
        ...(ranges ? ranges[index] : youtubeVideo(str(segment.video, 1000))),
        transcript: str(segment.transcript, 24000, false),
        ...(!source ? { audioSource: mediaSource(segment.audioSource) } : {}),
      }),
    );
    const minutes = ranges
      ? Math.ceil(
          ranges.reduce((total, range) => total + range.end - range.start, 0) /
            60,
        )
      : Number(input.minutes);
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440)
      throw new BadRequestException(
        "Total lesson duration must be between 1 and 1,440 minutes.",
      );
    const data = {
      title: str(input.title, 120),
      subject: str(input.subject, 60),
      teacher: account.name,
      owner: account.id,
      minutes,
      color: "mint",
      ...(source
        ? {
            videoUrl: youtubeWatchUrl(source.youtubeId),
            youtubeId: source.youtubeId,
            audioSource: mediaSource(input.audioSource),
          }
        : {}),
      segments,
    };
    return this.db.transaction(async (manager) => {
      const course = await manager.getRepository(Course).save({ data });
      for (let i = 0; i < segments.length; i++)
        await this.materials.queue(manager, course, i);
      const { audioSource, ...visible } = data;
      return {
        ...course,
        data: {
          ...visible,
          segments: segments.map(
            (segment: Parameters<typeof playbackSegment>[1]) => {
              const { audioSource, ...clip } = playbackSegment(data, segment);
              return clip;
            },
          ),
        },
      };
    });
  }
  async ownLessons(account: Account) {
    const courses = await this.db
      .getRepository(Course)
      .createQueryBuilder("course")
      .where(
        "course.removed = false AND JSON_UNQUOTE(JSON_EXTRACT(course.data, '$.owner')) = :owner",
        { owner: account.id },
      )
      .getMany();
    return this.materials.decorate(courses, true);
  }

  async updateTranscript(
    account: Account,
    id: string,
    input: Record<string, unknown>,
  ) {
    const index = Number(input.segment);
    const transcript = str(input.transcript, 24000);
    return this.db.transaction(async (manager) => {
      const repo = manager.getRepository(Course);
      const course = await repo.findOne({
        where: { id, removed: false },
        lock: { mode: "pessimistic_write" },
      });
      if (!course || course.data.owner !== account.id)
        throw new NotFoundException("Your lesson could not be found.");
      const segment =
        Number.isInteger(index) && index >= 0
          ? course.data.segments[index]
          : undefined;
      if (!segment || !(course.data.youtubeId || segment.youtubeId))
        throw new NotFoundException("YouTube segment could not be found.");
      segment.transcript = transcript;
      await repo.save(course);
      await this.materials.queue(manager, course, index, true);
      return { ok: true };
    });
  }
  async updateAudioSource(
    account: Account,
    id: string,
    input: Record<string, unknown>,
  ) {
    const index = Number(input.segment);
    const source = mediaSource(input.audioSource);
    return this.db.transaction(async (manager) => {
      const repo = manager.getRepository(Course);
      const course = await repo.findOne({
        where: { id, removed: false },
        lock: { mode: "pessimistic_write" },
      });
      const segment =
        Number.isInteger(index) && index >= 0
          ? course?.data.segments?.[index]
          : undefined;
      if (
        !segment ||
        !course ||
        course.data.owner !== account.id ||
        !playbackSegment(course.data, segment).youtubeId
      )
        throw new NotFoundException(
          "Your YouTube lesson segment could not be found.",
        );
      if (playbackSegment(course.data, segment).audioSource === source)
        return { ok: true };
      // Null explicitly removes the inherited source for this segment.
      segment.audioSource = source ?? null;
      await repo.save(course);
      if (source || !(await this.materials.ready(id, index))) {
        await this.materials.queue(manager, course, index, true);
      }
      return { ok: true };
    });
  }
  private readonly transcriptions = new Map<
    string,
    Promise<{ text: string }>
  >();
  async transcript(id: string, index: number): Promise<{ text: string }> {
    const course = await this.db
      .getRepository(Course)
      .findOneBy({ id, removed: false });
    const segment =
      Number.isInteger(index) && index >= 0
        ? course?.data.segments?.[index]
        : undefined;
    if (!segment) throw new NotFoundException("Lesson segment does not exist.");
    if (segment.transcript) return { text: segment.transcript };
    if (course?.data.youtubeId || segment.youtubeId) {
      const materials = await this.materials.imported(id, index);
      if (materials?.transcript) return { text: materials.transcript };
      throw new BadRequestException(
        "The YouTube transcript is not ready. Check this segment again after preparation.",
      );
    }
    const key = id + ":" + index;
    const repo = this.db.getRepository(LessonTranscript);
    const cached = await repo.findOneBy({ id: key });
    if (cached) return { text: cached.text };
    const existing = this.transcriptions.get(key);
    if (existing) return existing;
    const task = (async () => {
      const result = await studyRequest("transcribe", {
        video: segment.video,
      });
      const text = str(result.text, 60000);
      await repo.upsert({ id: key, text }, ["id"]);
      return { text };
    })();
    this.transcriptions.set(key, task);
    try {
      return await task;
    } finally {
      this.transcriptions.delete(key);
    }
  }
}

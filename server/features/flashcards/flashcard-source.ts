import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import { DataSource, In } from "typeorm";
import { bundledLessons } from "../../shared/bundled-lessons";
import {
  Course,
  LessonTranscript,
  SegmentMaterials,
} from "../lessons/lessons.model";

type SourceLesson = {
  title: string;
  subject: string;
  segments: Array<{ title: string; transcript?: string }>;
};

@Injectable()
export class FlashcardSource {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  async resolve(id: string, segment: number | null) {
    const bundled = bundledLessons.find((lesson) => lesson.id === id);
    const published = bundled
      ? null
      : await this.db.manager.findOneBy(Course, { id, removed: false });
    const lesson = bundled ?? (published?.data as SourceLesson | undefined);
    if (
      !lesson?.segments?.length ||
      (segment !== null && !lesson.segments[segment])
    )
      throw new NotFoundException(
        "This lesson or segment is no longer available.",
      );

    const selected =
      segment === null ? lesson.segments.map((_, index) => index) : [segment];
    const missing = selected
      .filter((index) => !lesson.segments[index].transcript?.trim())
      .map((index) => id + ":" + index);
    const transcripts = new Map<string, string>();
    if (missing.length) {
      const [cached, prepared] = await Promise.all([
        this.db.manager.findBy(LessonTranscript, { id: In(missing) }),
        this.db.manager.findBy(SegmentMaterials, { id: In(missing) }),
      ]);
      for (const row of [...cached, ...prepared]) {
        const text = "text" in row ? row.text : row.transcript;
        if (text?.trim()) transcripts.set(row.id, text);
      }
    }
    const materials = selected.map(
      (index) =>
        lesson.segments[index].transcript?.trim() ||
        transcripts.get(id + ":" + index) ||
        "",
    );
    if (materials.some((text) => !text))
      throw new BadRequestException(
        segment === null
          ? "Some lesson transcripts are unavailable. Choose a segment with a transcript, or try again after preparation."
          : "This segment has no transcript yet. Choose another segment or try again after preparation.",
      );

    const limit = Math.floor(60000 / materials.length) - 2;
    let remaining =
      60000 -
      materials.reduce(
        (total, text) => total + Math.min(text.length, limit) + 2,
        0,
      );
    const transcript = materials
      .map((text) => {
        const base = Math.min(text.length, limit);
        const extra = Math.max(0, Math.min(text.length - base, remaining));
        remaining -= extra;
        return text.slice(0, base + extra);
      })
      .join("\n\n");
    return {
      transcript,
      lessonId: id,
      lessonTitle: lesson.title.slice(0, 160),
      course: lesson.subject.slice(0, 120),
      segment,
      segmentTitle:
        segment === null ? null : lesson.segments[segment].title.slice(0, 160),
    };
  }
}

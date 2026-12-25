import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import { DataSource } from "typeorm";
import { Course, StructuredSummary } from "../lessons/lessons.model";
import { studyRequest } from "./study-client";
import { LessonMaterials } from "../lessons/lesson-materials";
import { str } from "../../shared/fields";
import { LessonsService } from "../lessons/lessons.service";

@Injectable()
export class StudyService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly materials: LessonMaterials,
    private readonly lessons: LessonsService,
  ) {}
  async study(action: string, input: Record<string, unknown>) {
    if (!["notes", "summary", "quiz", "assignment", "exam"].includes(action))
      throw new NotFoundException();
    const provided = str(input.transcript, 60000, false);
    const id = str(input.lessonId, 40, false);
    const index = Number(input.segment);
    let transcript = provided;
    let title = str(input.title, 160, false);
    if (id) {
      const course = await this.db.getRepository(Course).findOneBy({ id });
      if (course?.removed)
        throw new NotFoundException("This lesson is no longer available.");
      // Bundled demo lessons have local IDs and send their transcripts directly.
      if (course) {
        if (action === "assignment") {
          title = course.data.title;
          const segments: unknown[] = course.data.segments;
          const sources = await Promise.all(
            segments.map((_, segment) => this.lessons.transcript(id, segment)),
          );
          const limit = Math.floor(60000 / sources.length) - 1;
          transcript = sources
            .map(({ text }) => text.slice(0, limit))
            .join("\n");
        } else {
          const materials = await this.materials.ready(id, index);
          if (action === "notes" && materials?.notes) return materials.notes;
          if (action === "summary" && (materials?.structuredSummary || materials?.summary)) {
            return {
              text:
                materials.summary ||
                materials.structuredSummary?.text ||
                "",
              structured: materials.structuredSummary || null,
            };
          }
          if (action === "quiz" && materials?.quiz) return materials.quiz;
          transcript = (await this.lessons.transcript(id, index)).text;
          title = course.data.segments[index].title;
        }
      } else if (!provided) {
        throw new NotFoundException("Lesson segment does not exist.");
      }
    }

    if (action === "summary") {
      const structured = (await studyRequest("summary-structured", {
        transcript,
        title,
      })) as StructuredSummary;
      return {
        text: structured.text || structured.sessionOverview,
        structured,
      };
    }

    const result = await studyRequest(action, {
      transcript,
      title,
      minutes: Number(input.minutes) || 30,
      performance: Array.isArray(input.performance)
        ? input.performance.slice(0, 100)
        : [],
    });
    return result;
  }
}

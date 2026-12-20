import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import { DataSource } from "typeorm";
import { Course } from "../lessons/lessons.model";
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
    if (!["notes", "quiz", "assignment", "exam"].includes(action))
      throw new NotFoundException();
    const provided = str(input.transcript, 60000, false);
    const id = str(input.lessonId, 40, false);
    const index = Number(input.segment);
    let transcript = provided;
    if (id) {
      const course = await this.db.getRepository(Course).findOneBy({ id });
      if (course?.removed)
        throw new NotFoundException("This lesson is no longer available.");
      // Bundled demo lessons have local IDs and send their transcripts directly.
      if (course) {
        const materials = await this.materials.ready(id, index);
        if (action === "notes" && materials?.notes) return materials.notes;
        if (action === "quiz" && materials?.quiz) return materials.quiz;
        transcript = (await this.lessons.transcript(id, index)).text;
      } else if (!provided) {
        throw new NotFoundException("Lesson segment does not exist.");
      }
    }
    return studyRequest(action, {
      transcript,
      minutes: Number(input.minutes) || 30,
      performance: Array.isArray(input.performance)
        ? input.performance.slice(0, 100)
        : [],
    });
  }
}

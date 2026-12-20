import { Module } from "@nestjs/common";
import { LessonsController } from "./lessons.controller";
import { YouTubeController } from "./youtube.controller";
import { LessonsService } from "./lessons.service";
import { LessonMaterials } from "./lesson-materials";
import { YouTubeCaptions } from "./youtube-captions";
import { AccountsModule } from "../accounts/accounts.module";

@Module({
  imports: [AccountsModule],
  controllers: [LessonsController, YouTubeController],
  providers: [LessonsService, LessonMaterials, YouTubeCaptions],
  exports: [LessonsService, LessonMaterials],
})
export class LessonsModule {}

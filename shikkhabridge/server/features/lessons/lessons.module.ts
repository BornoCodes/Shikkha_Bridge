import { Module } from "@nestjs/common";
import { LessonsController } from "./lessons.controller";
import { YouTubeController } from "./youtube.controller";
import { LessonsService } from "./lessons.service";
import { LessonMaterials } from "./lesson-materials";
import { YouTubeCaptions } from "./youtube-captions";
import { TranscriptApi } from "./transcript-api";
import { TranscriptApiCredential } from "./transcript-api-credential";
import { AccountsModule } from "../accounts/accounts.module";

@Module({
  imports: [AccountsModule],
  controllers: [LessonsController, YouTubeController],
  providers: [
    LessonsService,
    LessonMaterials,
    YouTubeCaptions,
    TranscriptApi,
    TranscriptApiCredential,
  ],
  exports: [LessonsService, LessonMaterials, TranscriptApi],
})
export class LessonsModule {}

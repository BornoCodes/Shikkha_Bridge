import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { HealthController } from "./health.controller";
import { Account } from "./features/accounts/accounts.model";
import { Workspace } from "./features/workspace/workspace.model";
import { MarketPost, Payout } from "./features/marketplace/marketplace.model";
import {
  Course,
  LessonTranscript,
  YouTubeConnection,
  YouTubeAuthorization,
  SegmentMaterials,
} from "./features/lessons/lessons.model";
import { Report } from "./features/moderation/moderation.model";
import {
  ConsultationSlot,
  TutorChat,
  TutorMessage,
} from "./features/tutoring/tutoring.model";
import { AccountsModule } from "./features/accounts/accounts.module";
import { WorkspaceModule } from "./features/workspace/workspace.module";
import { LessonsModule } from "./features/lessons/lessons.module";
import { MarketplaceModule } from "./features/marketplace/marketplace.module";
import { TutoringModule } from "./features/tutoring/tutoring.module";
import { StudyModule } from "./features/study/study.module";
import { ModerationModule } from "./features/moderation/moderation.module";

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: "mysql",
      host: process.env.DB_HOST || "127.0.0.1",
      port: Number(process.env.DB_PORT) || 3306,
      username: process.env.DB_USER || "shikkha",
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME || "shikkhabridge",
      charset: "utf8mb4",
      timezone: "Z",
      entities: [
        Account,
        Workspace,
        Course,
        MarketPost,
        Report,
        Payout,
        ConsultationSlot,
        LessonTranscript,
        TutorChat,
        TutorMessage,
        YouTubeAuthorization,
        YouTubeConnection,
        SegmentMaterials,
      ],
      synchronize: process.env.DB_SYNC === "true",
    }),
    AccountsModule,
    WorkspaceModule,
    LessonsModule,
    MarketplaceModule,
    TutoringModule,
    StudyModule,
    ModerationModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}

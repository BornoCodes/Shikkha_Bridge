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
  TranscriptApiSetting,
} from "./features/lessons/lessons.model";
import { Report } from "./features/moderation/moderation.model";
import {
  AdminAuditLog,
  AdminDisputeCase,
  ContentFlag,
  NoteReviewDecision,
  SellerStrike,
} from "./features/moderation/admin-suite.model";
import {
  ConsultationSlot,
  TutorChat,
  TutorMessage,
} from "./features/tutoring/tutoring.model";
import {
  FeedbackConfig,
  StudentWarning,
  TutorReview,
} from "./features/tutoring/feedback.model";
import { AccountsModule } from "./features/accounts/accounts.module";
import { WorkspaceModule } from "./features/workspace/workspace.module";
import { LessonsModule } from "./features/lessons/lessons.module";
import { MarketplaceModule } from "./features/marketplace/marketplace.module";
import { TutoringModule } from "./features/tutoring/tutoring.module";
import { StudyModule } from "./features/study/study.module";
import { ModerationModule } from "./features/moderation/moderation.module";
import { TradingModule } from "./features/trading/trading.module";
import { tradingEntities } from "./features/trading/trading.model";
import { FlashcardsModule } from "./features/flashcards/flashcards.module";
import { AcademicsModule } from "./features/academics/academics.module";
import { SuiteModule } from "./features/suite/suite.module";
import { MotivationModule } from "./features/motivation/motivation.module";
import {
  AcademicReminder,
  AcademicTask,
  StudyPlan,
  StudySession,
} from "./features/academics/academics.model";
import {
  AbsenceLeaveRequest,
  AttendanceRecord,
  TrackerConfig,
} from "./features/academics/trackers.model";
import {
  Flashcard,
  FlashcardCollection,
} from "./features/flashcards/flashcard.model";
import {
  AssignmentSubmission,
  LessonAssignment,
} from "./features/study/assignment.model";
import {
  MockExamSession,
  QuestionBankItem,
} from "./features/study/exam-simulator.model";
import {
  ClassChallenge,
  MotivationConfig,
  StarTransaction,
  StudentMotivationProfile,
} from "./features/motivation/motivation.model";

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
        TranscriptApiSetting,
        ...tradingEntities,
        Flashcard,
        FlashcardCollection,
        StudyPlan,
        StudySession,
        AcademicTask,
        AcademicReminder,
        LessonAssignment,
        AssignmentSubmission,
        StarTransaction,
        StudentMotivationProfile,
        ClassChallenge,
        MotivationConfig,
        TutorReview,
        FeedbackConfig,
        StudentWarning,
        AdminAuditLog,
        NoteReviewDecision,
        SellerStrike,
        ContentFlag,
        AdminDisputeCase,
        QuestionBankItem,
        MockExamSession,
        AttendanceRecord,
        AbsenceLeaveRequest,
        TrackerConfig,
      ],
      synchronize: process.env.DB_SYNC === "true",
      extra: { allowPublicKeyRetrieval: true },
    }),
    AccountsModule,
    WorkspaceModule,
    LessonsModule,
    MarketplaceModule,
    TutoringModule,
    StudyModule,
    ModerationModule,
    TradingModule,
    FlashcardsModule,
    AcademicsModule,
    SuiteModule,
    MotivationModule,
  ],
  controllers: [HealthController],
})
export class AppModule { }

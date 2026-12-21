import { Module } from "@nestjs/common";
import { AccountsModule } from "../accounts/accounts.module";
import { ExamService } from "./exam.service";
import { FeedbackService } from "./feedback.service";
import { LearningController } from "./learning.controller";
import { LearningStore } from "./learning.store";
import { QuestionBank } from "./question-bank";
import { TrackersService } from "./trackers.service";
import { MotivationService } from "./motivation.service";
import { WeakTopicsService } from "./weak-topics.service";

@Module({
  imports: [AccountsModule],
  controllers: [LearningController],
  providers: [
    LearningStore,
    ExamService,
    QuestionBank,
    TrackersService,
    FeedbackService,
    MotivationService,
    WeakTopicsService,
  ],
})
export class LearningModule {}

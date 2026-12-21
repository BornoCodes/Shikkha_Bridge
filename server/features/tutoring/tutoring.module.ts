import { Module } from "@nestjs/common";
import { TutoringController } from "./tutoring.controller";
import { TutorFeedbackController } from "./feedback.controller";
import { Consultations } from "./consultations";
import { TutorChats } from "./tutor-chat";
import { TutorFeedbackService } from "./feedback.service";
import { AccountsModule } from "../accounts/accounts.module";
import { MotivationModule } from "../motivation/motivation.module";

@Module({
  imports: [AccountsModule, MotivationModule],
  controllers: [TutoringController, TutorFeedbackController],
  providers: [Consultations, TutorChats, TutorFeedbackService],
  exports: [TutorFeedbackService],
})
export class TutoringModule { }

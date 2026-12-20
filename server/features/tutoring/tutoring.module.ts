import { Module } from "@nestjs/common";
import { TutoringController } from "./tutoring.controller";
import { Consultations } from "./consultations";
import { TutorChats } from "./tutor-chat";
import { AccountsModule } from "../accounts/accounts.module";

@Module({
  imports: [AccountsModule],
  controllers: [TutoringController],
  providers: [Consultations, TutorChats],
})
export class TutoringModule {}

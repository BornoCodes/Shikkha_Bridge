import { Module } from "@nestjs/common";
import { StudyController } from "./study.controller";
import { StudyService } from "./study.service";
import { AccountsModule } from "../accounts/accounts.module";
import { LessonsModule } from "../lessons/lessons.module";

@Module({
  imports: [AccountsModule, LessonsModule],
  controllers: [StudyController],
  providers: [StudyService],
})
export class StudyModule {}

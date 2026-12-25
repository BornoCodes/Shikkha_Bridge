import { Module } from "@nestjs/common";
import { StudyController } from "./study.controller";
import { StudyService } from "./study.service";
import { AssignmentsController } from "./assignments.controller";
import { AssignmentsService } from "./assignments.service";
import { AccountsModule } from "../accounts/accounts.module";
import { LessonsModule } from "../lessons/lessons.module";

@Module({
  imports: [AccountsModule, LessonsModule],
  controllers: [StudyController, AssignmentsController],
  providers: [StudyService, AssignmentsService],
  exports: [AssignmentsService],
})
export class StudyModule { }

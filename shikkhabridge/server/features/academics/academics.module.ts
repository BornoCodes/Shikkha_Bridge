import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Headers,
  Module,
  Param,
  Patch,
  Post,
  Query,
} from "@nestjs/common";
import { AccountsModule } from "../accounts/accounts.module";
import { AuthService } from "../accounts/accounts.service";
import { ChecklistService } from "./checklist.service";
import { Input } from "./schedule-rules";
import { StudyPlannerService } from "./study-planner.service";

@Controller("api/academics")
class AcademicsController {
  constructor(
    private readonly auth: AuthService,
    private readonly plan: StudyPlannerService,
    private readonly checklist: ChecklistService,
  ) {}

  private async student(auth?: string) {
    return (await this.auth.auth(auth, "student")).id;
  }

  @Get("plan")
  @Header("Cache-Control", "private, no-store")
  async getPlan(
    @Query() query: Input,
    @Headers("authorization") auth?: string,
  ) {
    return this.plan.get(await this.student(auth), query);
  }
  @Post("plan/preview")
  async preview(
    @Body() body: Input = {},
    @Headers("authorization") auth?: string,
  ) {
    return this.plan.preview(await this.student(auth), body);
  }
  @Post("plan")
  async save(
    @Body() body: Input = {},
    @Headers("authorization") auth?: string,
  ) {
    return this.plan.save(await this.student(auth), body);
  }
  @Delete("plan")
  async archive(@Headers("authorization") auth?: string) {
    return this.plan.archive(await this.student(auth));
  }
  @Patch("sessions/:id")
  async sessionAction(
    @Param("id") id: string,
    @Body() body: Input = {},
    @Headers("authorization") auth?: string,
  ) {
    return this.plan.updateSession(await this.student(auth), id, body);
  }
  @Get("checklist")
  @Header("Cache-Control", "private, no-store")
  async tasks(@Headers("authorization") auth?: string) {
    return this.checklist.list(await this.student(auth));
  }
  @Post("checklist")
  async create(
    @Body() body: Input = {},
    @Headers("authorization") auth?: string,
  ) {
    return this.checklist.create(await this.student(auth), body);
  }
  @Patch("checklist/:id")
  async edit(
    @Param("id") id: string,
    @Body() body: Input = {},
    @Headers("authorization") auth?: string,
  ) {
    return this.checklist.edit(await this.student(auth), id, body);
  }
  @Patch("checklist/:id/status")
  async taskStatus(
    @Param("id") id: string,
    @Body() body: Input = {},
    @Headers("authorization") auth?: string,
  ) {
    return this.checklist.status(await this.student(auth), id, body);
  }
  @Delete("checklist/:id")
  async remove(
    @Param("id") id: string,
    @Headers("authorization") auth?: string,
  ) {
    return this.checklist.remove(await this.student(auth), id);
  }
  @Get("reminders")
  @Header("Cache-Control", "private, no-store")
  async reminders(@Headers("authorization") auth?: string) {
    return this.checklist.notifications(await this.student(auth));
  }
  @Post("reminders/read")
  async readAll(@Headers("authorization") auth?: string) {
    return this.checklist.read(await this.student(auth));
  }
  @Post("reminders/:id/read")
  async read(@Param("id") id: string, @Headers("authorization") auth?: string) {
    return this.checklist.read(await this.student(auth), id);
  }
}

@Module({
  imports: [AccountsModule],
  controllers: [AcademicsController],
  providers: [StudyPlannerService, ChecklistService],
})
export class AcademicsModule {}

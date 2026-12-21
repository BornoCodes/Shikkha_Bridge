import { Body, Controller, Headers, Param, Post } from "@nestjs/common";
import { AuthService } from "../accounts/accounts.service";
import { StudyService } from "./study.service";

@Controller("api")
export class StudyController {
  constructor(
    private readonly authService: AuthService,
    private readonly service: StudyService,
  ) {}
  @Post("study/:action") async study(
    @Param("action") action: string,
    @Body() input: Record<string, unknown>,
    @Headers("authorization") auth?: string,
  ) {
    await this.authService.auth(auth, "student");
    return this.service.study(action, input);
  }
}

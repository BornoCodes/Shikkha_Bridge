import { Body, Controller, Get, Headers, Param, Post } from "@nestjs/common";
import { AuthService } from "../accounts/accounts.service";
import { ModerationService } from "./moderation.service";
import { str } from "../../shared/fields";

@Controller("api")
export class ModerationController {
  constructor(
    private readonly authService: AuthService,
    private readonly service: ModerationService,
  ) {}
  @Get("admin") async admin(@Headers("authorization") auth?: string) {
    await this.authService.auth(auth, "admin");
    return this.service.admin();
  }

  @Post("admin/:action") async moderate(
    @Param("action") action: string,
    @Body() input: Record<string, unknown>,
    @Headers("authorization") auth?: string,
  ) {
    await this.authService.auth(auth, "admin");
    return this.service.moderate(action, str(input.id, 40));
  }
}

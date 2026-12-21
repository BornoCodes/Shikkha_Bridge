import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  Param,
  Post,
} from "@nestjs/common";
import { AuthService } from "../accounts/accounts.service";
import { TranscriptApi } from "../lessons/transcript-api";
import { ModerationService } from "./moderation.service";
import { str } from "../../shared/fields";

@Controller("api")
export class ModerationController {
  constructor(
    private readonly authService: AuthService,
    private readonly service: ModerationService,
    private readonly transcriptApi: TranscriptApi,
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

  @Get("admin/settings/transcript-api")
  @Header("Cache-Control", "no-store")
  async transcriptApiStatus(@Headers("authorization") auth?: string) {
    await this.authService.auth(auth, "admin");
    return this.transcriptApi.status();
  }

  @Post("admin/settings/transcript-api")
  @Header("Cache-Control", "no-store")
  async saveTranscriptApiKey(
    @Body("key") key: unknown,
    @Headers("authorization") auth?: string,
  ) {
    await this.authService.auth(auth, "admin");
    return this.transcriptApi.configure(key);
  }
}

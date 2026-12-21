import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  Post,
  Query,
} from "@nestjs/common";
import { AuthService } from "../accounts/accounts.service";
import { ForestService } from "./forest.service";

@Controller("api/forest")
export class ForestController {
  constructor(
    private readonly auth: AuthService,
    private readonly forest: ForestService,
  ) {}

  @Get()
  @Header("Cache-Control", "private, no-store")
  async get(
    @Query("timezone") timezone?: string,
    @Headers("authorization") auth?: string,
  ) {
    return this.forest.get(
      (await this.auth.auth(auth, "student")).id,
      timezone,
    );
  }

  @Post("trees")
  async plant(
    @Body() input: Record<string, unknown>,
    @Headers("authorization") auth?: string,
  ) {
    return this.forest.plant(
      (await this.auth.auth(auth, "student")).id,
      input?.species,
      input?.request,
    );
  }
}

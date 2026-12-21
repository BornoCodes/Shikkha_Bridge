import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Headers,
  Param,
  Patch,
  Post,
} from "@nestjs/common";
import { AuthService } from "../accounts/accounts.service";
import { FlashcardsService } from "./flashcards.service";

@Controller("api/flashcards")
export class FlashcardsController {
  constructor(
    private readonly auth: AuthService,
    private readonly service: FlashcardsService,
  ) {}

  private async student(auth: string | undefined) {
    return (await this.auth.auth(auth, "student")).id;
  }

  @Get()
  @Header("Cache-Control", "private, no-store")
  async list(@Headers("authorization") auth: string | undefined) {
    return this.service.list(await this.student(auth));
  }

  @Get(":id")
  @Header("Cache-Control", "private, no-store")
  async get(
    @Headers("authorization") auth: string | undefined,
    @Param("id") id: string,
  ) {
    return this.service.get(await this.student(auth), id);
  }

  @Post("generate")
  @Header("Cache-Control", "private, no-store")
  async generate(
    @Headers("authorization") auth: string | undefined,
    @Body() input: Record<string, unknown>,
  ) {
    return this.service.generate(await this.student(auth), input);
  }

  @Post(":id/save")
  @Header("Cache-Control", "private, no-store")
  async save(
    @Headers("authorization") auth: string | undefined,
    @Param("id") id: string,
  ) {
    return this.service.save(await this.student(auth), id);
  }

  @Patch(":id")
  async rename(
    @Headers("authorization") auth: string | undefined,
    @Param("id") id: string,
    @Body() input: Record<string, unknown>,
  ) {
    return this.service.rename(await this.student(auth), id, input);
  }

  @Delete(":id")
  async remove(
    @Headers("authorization") auth: string | undefined,
    @Param("id") id: string,
  ) {
    return this.service.remove(await this.student(auth), id);
  }

  @Patch(":id/cards/:cardId")
  async revise(
    @Headers("authorization") auth: string | undefined,
    @Param("id") id: string,
    @Param("cardId") card: string,
    @Body() input: Record<string, unknown>,
  ) {
    return this.service.revise(await this.student(auth), id, card, input);
  }
}

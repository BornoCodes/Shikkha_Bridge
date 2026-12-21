import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  Param,
  Post,
  Query,
} from "@nestjs/common";
import { AuthService } from "../accounts/accounts.service";
import { Consultations } from "./consultations";
import { TutorChats } from "./tutor-chat";

@Controller("api")
export class TutoringController {
  constructor(
    private readonly authService: AuthService,
    private readonly consultations: Consultations,
    private readonly chats: TutorChats,
  ) {}
  @Get("consultations") async slots(@Headers("authorization") auth?: string) {
    return this.consultations.list(await this.authService.auth(auth));
  }

  @Post("consultations") async addSlot(
    @Body() input: Record<string, unknown>,
    @Headers("authorization") auth?: string,
  ) {
    return this.consultations.publish(
      await this.authService.auth(auth, "teacher"),
      input,
    );
  }

  @Post("consultations/:id/book") async book(
    @Param("id") id: string,
    @Headers("authorization") auth?: string,
  ) {
    return this.consultations.book(
      await this.authService.auth(auth, "student"),
      id,
    );
  }

  @Get("tutor-chats")
  @Header("Cache-Control", "no-store")
  async tutorChats(@Headers("authorization") auth?: string) {
    return this.chats.list(await this.authService.auth(auth));
  }

  @Post("tutor-chats") async openChat(
    @Body() input: Record<string, unknown>,
    @Headers("authorization") auth?: string,
  ) {
    return this.chats.open(await this.authService.auth(auth), input);
  }

  @Get("tutor-chats/:id")
  @Header("Cache-Control", "no-store")
  async readChat(
    @Param("id") id: string,
    @Query("before") before?: string,
    @Headers("authorization") auth?: string,
  ) {
    return this.chats.read(await this.authService.auth(auth), id, before);
  }

  @Post("tutor-chats/:id/messages") async sendChat(
    @Param("id") id: string,
    @Body() input: Record<string, unknown>,
    @Headers("authorization") auth?: string,
  ) {
    return this.chats.send(await this.authService.auth(auth), id, input);
  }

  @Post("tutor-chats/:id/meeting") async meeting(
    @Param("id") id: string,
    @Body() input: Record<string, unknown>,
    @Headers("authorization") auth?: string,
  ) {
    return this.chats.meeting(await this.authService.auth(auth), id, input);
  }
}

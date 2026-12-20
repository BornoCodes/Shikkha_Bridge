import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Headers,
  Param,
  Post,
} from "@nestjs/common";
import { AuthService } from "../accounts/accounts.service";
import { LessonsService } from "./lessons.service";
import { LessonMaterials } from "./lesson-materials";
import { str } from "../../shared/fields";

@Controller("api")
export class LessonsController {
  constructor(
    private readonly authService: AuthService,
    private readonly service: LessonsService,
    private readonly materials: LessonMaterials,
  ) {}
  @Get("lessons") courses() {
    return this.service.courses();
  }

  @Get("lessons/owned")
  @Header("Cache-Control", "no-store")
  async ownLessons(@Headers("authorization") auth?: string) {
    return this.service.ownLessons(
      await this.authService.auth(auth, "teacher"),
    );
  }

  @Delete("lesson/:id")
  async deleteLesson(
    @Param("id") id: string,
    @Headers("authorization") auth?: string,
  ) {
    return this.service.deleteLesson(
      await this.authService.auth(auth, "teacher"),
      str(id, 40),
    );
  }

  @Post("lesson/:id/prepare")
  async prepareLesson(
    @Param("id") id: string,
    @Body() input: Record<string, unknown>,
    @Headers("authorization") auth?: string,
  ) {
    return this.materials.retry(
      (await this.authService.auth(auth, "teacher")).id,
      id,
      Number(input.segment),
    );
  }

  @Post("lesson/:id/audio-source")
  async audioSource(
    @Param("id") id: string,
    @Body() input: Record<string, unknown>,
    @Headers("authorization") auth?: string,
  ) {
    return this.service.updateAudioSource(
      await this.authService.auth(auth, "teacher"),
      id,
      input,
    );
  }

  @Post("lesson/:id/captions") async captions(
    @Param("id") id: string,
    @Body() input: Record<string, unknown>,
    @Headers("authorization") auth?: string,
  ) {
    return this.service.updateTranscript(
      await this.authService.auth(auth, "teacher"),
      id,
      input,
    );
  }

  @Post("lesson/report") async reportCourse(
    @Body() input: Record<string, unknown>,
    @Headers("authorization") auth?: string,
  ) {
    await this.authService.auth(auth);
    return this.service.reportCourse(str(input.id, 40));
  }

  @Post("lesson") async publish(
    @Body() input: object,
    @Headers("authorization") auth?: string,
  ) {
    return this.service.publish(
      await this.authService.auth(auth, "teacher"),
      input,
    );
  }

  @Post("lesson/:id/transcript") async transcript(
    @Param("id") id: string,
    @Body() input: Record<string, unknown>,
    @Headers("authorization") auth?: string,
  ) {
    await this.authService.auth(auth, "student");
    return this.service.transcript(id, Number(input.segment));
  }
}

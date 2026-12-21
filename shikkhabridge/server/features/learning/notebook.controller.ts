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
import { Input } from "./learning.model";
import { NotebookService } from "./notebook.service";

@Controller("api/learning")
export class NotebookController {
  constructor(
    private readonly auth: AuthService,
    private readonly notebook: NotebookService,
  ) {}

  @Get("notebook")
  @Header("Cache-Control", "private, no-store")
  async list(@Headers("authorization") auth?: string) {
    return this.notebook.list((await this.auth.auth(auth, "student")).id);
  }

  @Patch("notebook/:id")
  async edit(
    @Param("id") id: string,
    @Body() input: Input,
    @Headers("authorization") auth?: string,
  ) {
    return this.notebook.update(
      (await this.auth.auth(auth, "student")).id,
      id,
      input ?? {},
    );
  }

  @Delete("notebook/:id")
  async remove(
    @Param("id") id: string,
    @Headers("authorization") auth?: string,
  ) {
    return this.notebook.remove((await this.auth.auth(auth, "student")).id, id);
  }

  @Post("notebook/:id/revise")
  async revise(
    @Param("id") id: string,
    @Body() input: Input,
    @Headers("authorization") auth?: string,
  ) {
    return this.notebook.revise(
      (await this.auth.auth(auth, "student")).id,
      id,
      input ?? {},
    );
  }

  @Get("teaching/:course/notebook")
  @Header("Cache-Control", "private, no-store")
  async classNotebook(
    @Param("course") course: string,
    @Headers("authorization") auth?: string,
  ) {
    return this.notebook.classNotebook(
      (await this.auth.auth(auth, "teacher")).id,
      course,
    );
  }

  @Patch("teaching/:course/notebook")
  async settings(
    @Param("course") course: string,
    @Body() input: Input,
    @Headers("authorization") auth?: string,
  ) {
    return this.notebook.classSettings(
      (await this.auth.auth(auth, "teacher")).id,
      course,
      input ?? {},
    );
  }

  @Patch("teaching/:course/notebook/annotation")
  async annotate(
    @Param("course") course: string,
    @Body() input: Input,
    @Headers("authorization") auth?: string,
  ) {
    return this.notebook.annotate(
      (await this.auth.auth(auth, "teacher")).id,
      course,
      input ?? {},
    );
  }

  @Get("teaching/:course/notebook/students/:student")
  @Header("Cache-Control", "private, no-store")
  async student(
    @Param("course") course: string,
    @Param("student") student: string,
    @Headers("authorization") auth?: string,
  ) {
    return this.notebook.classStudent(
      (await this.auth.auth(auth, "teacher")).id,
      course,
      student,
    );
  }
}

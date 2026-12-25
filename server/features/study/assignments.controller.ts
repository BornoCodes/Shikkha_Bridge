import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Put,
} from "@nestjs/common";
import { AuthService } from "../accounts/accounts.service";
import { AssignmentsService } from "./assignments.service";

@Controller("api/assignments")
export class AssignmentsController {
  constructor(
    private readonly authService: AuthService,
    private readonly service: AssignmentsService,
  ) {}

  @Get("teacher")
  async teacherList(@Headers("authorization") auth?: string) {
    return this.service.teacherAssignments(
      await this.authService.auth(auth, "teacher"),
    );
  }

  @Post("generate/:courseId")
  async generate(
    @Param("courseId") courseId: string,
    @Body() input: Record<string, unknown>,
    @Headers("authorization") auth?: string,
  ) {
    return this.service.generateForTeacher(
      await this.authService.auth(auth, "teacher"),
      courseId,
      Boolean(input?.regenerate),
    );
  }

  @Put(":id")
  async update(
    @Param("id") id: string,
    @Body() input: Record<string, unknown>,
    @Headers("authorization") auth?: string,
  ) {
    return this.service.updateAssignment(
      await this.authService.auth(auth, "teacher"),
      id,
      input,
    );
  }

  @Post(":id/approve")
  async approve(
    @Param("id") id: string,
    @Headers("authorization") auth?: string,
  ) {
    return this.service.setApproval(
      await this.authService.auth(auth, "teacher"),
      id,
      true,
    );
  }

  @Post(":id/unpublish")
  async unpublish(
    @Param("id") id: string,
    @Headers("authorization") auth?: string,
  ) {
    return this.service.setApproval(
      await this.authService.auth(auth, "teacher"),
      id,
      false,
    );
  }

  @Get("student")
  async studentList(@Headers("authorization") auth?: string) {
    return this.service.studentAssignments(
      await this.authService.auth(auth, "student"),
    );
  }

  @Post(":id/submit")
  async submit(
    @Param("id") id: string,
    @Body() input: Record<string, unknown>,
    @Headers("authorization") auth?: string,
  ) {
    return this.service.submitAssignment(
      await this.authService.auth(auth, "student"),
      id,
      input,
    );
  }
}

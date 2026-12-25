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
import { TutorFeedbackService } from "./feedback.service";
import type { FeedbackSettings } from "./feedback.model";

@Controller("api/feedback")
export class TutorFeedbackController {
  constructor(
    private readonly authService: AuthService,
    private readonly feedback: TutorFeedbackService,
  ) { }

  @Get("student")
  async studentView(@Headers("authorization") auth?: string) {
    return this.feedback.studentDashboard(
      await this.authService.auth(auth, "student"),
    );
  }

  @Post()
  async submit(
    @Body() body: any,
    @Headers("authorization") auth?: string,
  ) {
    return this.feedback.submitReview(
      await this.authService.auth(auth, "student"),
      body,
    );
  }

  @Put(":id")
  async edit(
    @Param("id") id: string,
    @Body() body: any,
    @Headers("authorization") auth?: string,
  ) {
    return this.feedback.editReview(
      await this.authService.auth(auth, "student"),
      id,
      body,
    );
  }

  @Post(":id/helpful")
  async helpful(
    @Param("id") id: string,
    @Headers("authorization") auth?: string,
  ) {
    return this.feedback.toggleHelpful(
      await this.authService.auth(auth),
      id,
    );
  }

  @Post(":id/report")
  async report(
    @Param("id") id: string,
    @Body() body: { reason?: string },
    @Headers("authorization") auth?: string,
  ) {
    return this.feedback.reportReview(
      await this.authService.auth(auth),
      id,
      body.reason || "Inappropriate review",
    );
  }

  @Get("tutor/:name")
  async tutorPublic(
    @Param("name") name: string,
    @Headers("authorization") auth?: string,
  ) {
    let viewerId: string | undefined;
    if (auth) {
      try {
        viewerId = (await this.authService.auth(auth)).id;
      } catch {
        viewerId = undefined;
      }
    }
    return this.feedback.publicTutorProfile(decodeURIComponent(name), viewerId);
  }

  @Get("teacher")
  async teacherView(@Headers("authorization") auth?: string) {
    return this.feedback.teacherDashboard(
      await this.authService.auth(auth, "teacher"),
    );
  }

  @Post(":id/reply")
  async reply(
    @Param("id") id: string,
    @Body() body: { reply: string },
    @Headers("authorization") auth?: string,
  ) {
    return this.feedback.replyToReview(
      await this.authService.auth(auth, "teacher"),
      id,
      body.reply,
    );
  }

  @Get("admin")
  async adminView(@Headers("authorization") auth?: string) {
    return this.feedback.adminOverview(
      await this.authService.auth(auth, "admin"),
    );
  }

  @Post("admin/:id/moderate")
  async adminModerate(
    @Param("id") id: string,
    @Body() body: { action: "approve" | "hide" | "remove" | "warn"; reason?: string },
    @Headers("authorization") auth?: string,
  ) {
    return this.feedback.adminModerate(
      await this.authService.auth(auth, "admin"),
      id,
      body.action,
      body.reason,
    );
  }

  @Put("admin/config")
  async adminConfig(
    @Body() body: Partial<FeedbackSettings>,
    @Headers("authorization") auth?: string,
  ) {
    return this.feedback.updateSettings(
      await this.authService.auth(auth, "admin"),
      body,
    );
  }
}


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
import { MotivationService } from "./motivation.service";
import type { MotivationRules } from "./motivation.model";

@Controller("api/motivation")
export class MotivationController {
  constructor(
    private readonly authService: AuthService,
    private readonly motivation: MotivationService,
  ) { }

  @Get("me")
  async myStars(@Headers("authorization") auth?: string) {
    return this.motivation.studentDashboard(
      await this.authService.auth(auth, "student"),
    );
  }

  @Put("privacy")
  async setPrivacy(
    @Body() body: { leaderboardOptIn?: boolean },
    @Headers("authorization") auth?: string,
  ) {
    return this.motivation.setPrivacy(
      await this.authService.auth(auth, "student"),
      Boolean(body.leaderboardOptIn),
    );
  }

  @Get("teacher")
  async teacherView(@Headers("authorization") auth?: string) {
    return this.motivation.teacherOverview(
      await this.authService.auth(auth, "teacher"),
    );
  }

  @Post("teacher/bonus")
  async teacherBonus(
    @Body() body: { studentId: string; amount: number; reason: string },
    @Headers("authorization") auth?: string,
  ) {
    return this.motivation.awardTeacherBonus(
      await this.authService.auth(auth, "teacher"),
      body.studentId,
      body.amount,
      body.reason,
    );
  }

  @Post("teacher/challenges")
  async createChallenge(
    @Body()
    body: {
      title: string;
      description?: string;
      rewardStars?: number;
      dueDate?: string;
    },
    @Headers("authorization") auth?: string,
  ) {
    return this.motivation.createChallenge(
      await this.authService.auth(auth, "teacher"),
      body,
    );
  }

  @Post("teacher/challenges/:id/award")
  async awardChallenge(
    @Param("id") id: string,
    @Body() body: { studentId: string },
    @Headers("authorization") auth?: string,
  ) {
    return this.motivation.completeChallengeForStudent(
      await this.authService.auth(auth, "teacher"),
      id,
      body.studentId,
    );
  }

  @Get("admin/config")
  async getConfig(@Headers("authorization") auth?: string) {
    await this.authService.auth(auth, "admin");
    return this.motivation.getRules();
  }

  @Put("admin/config")
  async updateConfig(
    @Body() body: Partial<MotivationRules>,
    @Headers("authorization") auth?: string,
  ) {
    return this.motivation.updateRules(
      await this.authService.auth(auth, "admin"),
      body,
    );
  }
}


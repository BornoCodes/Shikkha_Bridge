import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Headers,
  Param,
  Post,
  Query,
  Redirect,
} from "@nestjs/common";
import { AuthService } from "../accounts/accounts.service";
import { MarketplaceService } from "./marketplace.service";

@Controller("api")
export class MarketplaceController {
  constructor(
    private readonly authService: AuthService,
    private readonly service: MarketplaceService,
  ) {}

  private async studentOrTeacher(auth?: string) {
    const account = await this.authService.auth(auth);
    if (account.role === "student") return account;
    if (account.role === "teacher" && account.approved) return account;
    throw new ForbiddenException(
      "Sign in as a student or an approved teacher to access notes marketplace.",
    );
  }

  @Get("market") async market(@Headers("authorization") auth?: string) {
    return this.service.market(await this.studentOrTeacher(auth));
  }

  @Get("market/notifications") async notifications(
    @Headers("authorization") auth?: string,
  ) {
    return this.service.notifications(await this.studentOrTeacher(auth));
  }

  @Get("market/payment/:id") async paymentDetails(
    @Param("id") id: string,
    @Headers("authorization") auth?: string,
  ) {
    return this.service.paymentDetails(
      await this.studentOrTeacher(auth),
      id,
    );
  }

  @Post("market/request") async requestTopic(
    @Body() input: Record<string, unknown>,
    @Headers("authorization") auth?: string,
  ) {
    return this.service.requestTopic(
      await this.authService.auth(auth, "student"),
      input,
    );
  }

  @Post("market/toggle-request") async toggleRequest(
    @Body() input: Record<string, unknown>,
    @Headers("authorization") auth?: string,
  ) {
    return this.service.toggleRequest(
      await this.authService.auth(auth, "student"),
      input,
    );
  }

  @Post("market/prepare") async markPreparing(
    @Body() input: Record<string, unknown>,
    @Headers("authorization") auth?: string,
  ) {
    return this.service.markPreparing(
      await this.authService.auth(auth, "teacher"),
      input,
    );
  }

  @Post("market/publish-notes") async publishNotes(
    @Body() input: Record<string, unknown>,
    @Headers("authorization") auth?: string,
  ) {
    return this.service.publishTeacherNotes(
      await this.authService.auth(auth, "teacher"),
      input,
    );
  }

  @Post("market/close-bidding") async closeBidding(
    @Body() input: Record<string, unknown>,
    @Headers("authorization") auth?: string,
  ) {
    return this.service.closeBidding(
      await this.authService.auth(auth, "teacher"),
      input,
    );
  }

  @Post("market/sslcommerz/init") async initiateSslCommerz(
    @Body() input: Record<string, unknown>,
    @Headers("authorization") auth?: string,
  ) {
    return this.service.initiateSslCommerz(
      await this.authService.auth(auth, "student"),
      input,
    );
  }

  @Post("market/sslcommerz/confirm-sandbox") async confirmSslCommerzSandbox(
    @Body() input: Record<string, unknown>,
    @Headers("authorization") auth?: string,
  ) {
    return this.service.confirmSslCommerzSandbox(
      await this.authService.auth(auth, "student"),
      input,
    );
  }

  @Post("market/bkash/init") async initiateBkash(
    @Body() input: Record<string, unknown>,
    @Headers("authorization") auth?: string,
  ) {
    return this.service.initiateBkash(
      await this.authService.auth(auth, "student"),
      input,
    );
  }

  @Post("market/bkash/confirm-sandbox") async confirmBkashSandbox(
    @Body() input: Record<string, unknown>,
    @Headers("authorization") auth?: string,
  ) {
    return this.service.confirmBkashSandbox(
      await this.authService.auth(auth, "student"),
      input,
    );
  }

  @Post("market/sslcommerz/success/:id")
  @Redirect("/", 303)
  async sslCommerzSuccess(
    @Param("id") id: string,
    @Body() body: Record<string, unknown>,
    @Query() query: Record<string, unknown>,
  ) {
    const result = await this.service.sslCommerzCallback(id, "success", {
      ...query,
      ...body,
    });
    return { url: `/?payment=${result}#payment/${id}` };
  }

  @Post("market/sslcommerz/fail/:id")
  @Redirect("/", 303)
  async sslCommerzFail(
    @Param("id") id: string,
    @Body() body: Record<string, unknown>,
    @Query() query: Record<string, unknown>,
  ) {
    await this.service.sslCommerzCallback(id, "fail", { ...query, ...body });
    return { url: `/?payment=failed#payment/${id}` };
  }

  @Post("market/sslcommerz/cancel/:id")
  @Redirect("/", 303)
  async sslCommerzCancel(
    @Param("id") id: string,
    @Body() body: Record<string, unknown>,
    @Query() query: Record<string, unknown>,
  ) {
    await this.service.sslCommerzCallback(id, "cancel", { ...query, ...body });
    return { url: `/?payment=cancelled#payment/${id}` };
  }

  @Post("market/sslcommerz/ipn/:id")
  async sslCommerzIpn(
    @Param("id") id: string,
    @Body() body: Record<string, unknown>,
  ) {
    const result = await this.service.sslCommerzCallback(id, "ipn", body);
    return { status: result };
  }

  @Post("market/note") async post(
    @Body() input: Record<string, unknown>,
    @Headers("authorization") auth?: string,
  ) {
    // Students can only submit topic requests; only approved teachers can upload/publish notes.
    return this.service.requestTopic(
      await this.authService.auth(auth, "student"),
      input,
    );
  }

  @Post("market/payout") async payout(
    @Body() input: Record<string, unknown>,
    @Headers("authorization") auth?: string,
  ) {
    return this.service.payout(
      await this.studentOrTeacher(auth),
      input,
    );
  }

  @Post("market/:action") async react(
    @Param("action") action: string,
    @Body() input: Record<string, unknown>,
    @Headers("authorization") auth?: string,
  ) {
    return this.service.react(
      await this.authService.auth(auth, "student"),
      action,
      input,
    );
  }

  @Get("market/callback/:id")
  @Redirect("/", 303)
  async callback(
    @Param("id") id: string,
    @Query("paymentID") paymentID: string,
    @Query("status") status: string,
  ) {
    if (!paymentID) throw new BadRequestException("Missing payment ID.");
    const result = await this.service.callback(id, paymentID, status);
    return { url: `/?payment=${result}#payment/${id}` };
  }
}

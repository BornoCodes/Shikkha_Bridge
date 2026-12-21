import {
  BadRequestException,
  Body,
  Controller,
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
  @Get("market") async market(@Headers("authorization") auth?: string) {
    return this.service.market(await this.authService.auth(auth, "student"));
  }

  @Post("market/note") async post(
    @Body() input: Record<string, unknown>,
    @Headers("authorization") auth?: string,
  ) {
    return this.service.post(
      await this.authService.auth(auth, "student"),
      input,
    );
  }

  @Post("market/payout") async payout(
    @Body() input: Record<string, unknown>,
    @Headers("authorization") auth?: string,
  ) {
    return this.service.payout(
      await this.authService.auth(auth, "student"),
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
    return { url: "/?payment=" + result + "#auction" };
  }
}

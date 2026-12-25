import {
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
import { DemandService } from "./demand.service";
import { SalesService } from "./sales.service";
import { WalletService } from "./wallet.service";
import { TradingQueries } from "./trading-queries.service";
import { TradingAdmin } from "./trading-admin.service";

type Input = Record<string, unknown>;
type HeaderValue = string | undefined;

@Controller("api/trading")
export class TradingController {
  constructor(
    private readonly auth: AuthService,
    private readonly sales: SalesService,
    private readonly demand: DemandService,
    private readonly wallet: WalletService,
    private readonly queries: TradingQueries,
    private readonly admin: TradingAdmin,
  ) {}

  private async student(auth: HeaderValue) {
    return (await this.auth.auth(auth, "student")).id;
  }
  private async walletOwner(auth: HeaderValue) {
    const account = await this.auth.auth(auth);
    if (!account.approved || !["student", "teacher"].includes(account.role))
      throw new ForbiddenException();
    return account.id;
  }
  private async educator(auth: HeaderValue) {
    const account = await this.auth.auth(auth);
    if (!account.approved || !["teacher", "admin"].includes(account.role))
      throw new ForbiddenException();
  }

  @Get("market")
  async market(
    @Headers("authorization") auth: HeaderValue,
    @Query() query: Input,
  ) {
    return this.queries.market(await this.student(auth), query);
  }
  @Get("market/:id")
  async listing(
    @Headers("authorization") auth: HeaderValue,
    @Param("id") id: string,
  ) {
    return this.queries.detail(await this.student(auth), id);
  }
  @Get("sales")
  async mySales(@Headers("authorization") auth: HeaderValue) {
    return this.queries.sales(await this.student(auth));
  }
  @Post("sales")
  async publish(
    @Headers("authorization") auth: HeaderValue,
    @Body() body: Input,
  ) {
    return this.sales.publish(await this.student(auth), body);
  }
  @Post("sales/:id/submit")
  async submit(
    @Headers("authorization") auth: HeaderValue,
    @Param("id") id: string,
  ) {
    return this.sales.submit(await this.student(auth), id);
  }
  @Post("sales/:id/cancel")
  async cancel(
    @Headers("authorization") auth: HeaderValue,
    @Param("id") id: string,
  ) {
    return this.sales.cancel(await this.student(auth), id);
  }
  @Post("sales/:id/relist")
  async relist(
    @Headers("authorization") auth: HeaderValue,
    @Param("id") id: string,
  ) {
    return this.sales.relist(await this.student(auth), id);
  }
  @Post("market/:id/bid")
  async bid(
    @Headers("authorization") auth: HeaderValue,
    @Param("id") id: string,
    @Body() body: Input,
  ) {
    return this.sales.bid(id, await this.student(auth), body);
  }
  @Post("market/:id/buy")
  async buy(
    @Headers("authorization") auth: HeaderValue,
    @Param("id") id: string,
  ) {
    return this.sales.buy(id, await this.student(auth));
  }
  @Post("market/:id/watch")
  async watch(
    @Headers("authorization") auth: HeaderValue,
    @Param("id") id: string,
    @Body() body: Input,
  ) {
    return this.sales.watch(
      id,
      await this.student(auth),
      body.enabled === true,
    );
  }
  @Post("market/:id/report")
  async report(
    @Headers("authorization") auth: HeaderValue,
    @Param("id") id: string,
    @Body() body: Input,
  ) {
    return this.sales.report(id, await this.student(auth), body.reason);
  }
  @Get("purchases")
  async purchases(@Headers("authorization") auth: HeaderValue) {
    return this.queries.purchases(await this.student(auth));
  }
  @Get("purchases/:id/file")
  async purchasedFile(
    @Headers("authorization") auth: HeaderValue,
    @Param("id") id: string,
  ) {
    return this.sales.download(id, await this.student(auth));
  }
  @Post("purchases/:id/:action")
  async purchaseAction(
    @Headers("authorization") auth: HeaderValue,
    @Param("id") id: string,
    @Param("action") action: string,
    @Body() body: Input,
  ) {
    const account = await this.student(auth);
    if (!["accept", "review", "dispute"].includes(action))
      throw new ForbiddenException();
    return this.sales.finishPurchase(id, account, action, body);
  }

  @Get("requests")
  async requests(
    @Headers("authorization") auth: HeaderValue,
    @Query("view") view = "",
  ) {
    return this.queries.requests(await this.student(auth), view);
  }
  @Post("requests")
  async request(
    @Headers("authorization") auth: HeaderValue,
    @Body() body: Input,
  ) {
    return this.demand.create(await this.student(auth), body);
  }
  @Post("requests/:id/join")
  async join(
    @Headers("authorization") auth: HeaderValue,
    @Param("id") id: string,
    @Body() body: Input,
  ) {
    return this.demand.join(await this.student(auth), id, body.budget);
  }
  @Post("requests/:id/claim")
  async claim(
    @Headers("authorization") auth: HeaderValue,
    @Param("id") id: string,
  ) {
    return this.demand.claim(await this.student(auth), id);
  }
  @Post("requests/:id/renew")
  async renew(
    @Headers("authorization") auth: HeaderValue,
    @Param("id") id: string,
  ) {
    return this.demand.renew(await this.student(auth), id);
  }

  @Get("wallet")
  async walletView(@Headers("authorization") auth: HeaderValue) {
    return this.queries.wallet(await this.walletOwner(auth));
  }
  @Post("wallet/orders")
  async order(
    @Headers("authorization") auth: HeaderValue,
    @Body() body: Input,
  ) {
    const account = await this.walletOwner(auth);
    if (body.listing || body.consultation) await this.student(auth);
    return this.wallet.start(account, body);
  }
  @Post("wallet/orders/:id/demo/:action")
  async demo(
    @Headers("authorization") auth: HeaderValue,
    @Param("id") id: string,
    @Param("action") action: string,
  ) {
    const account = await this.walletOwner(auth);
    if (!["confirm", "cancel", "fail"].includes(action))
      throw new ForbiddenException();
    return this.wallet.demo(account, id, action);
  }
  @Get("callback/:id")
  @Redirect("/#wallet", 303)
  async callback(
    @Param("id") id: string,
    @Query("paymentID") payment: string,
    @Query("status") status: string,
  ) {
    await this.wallet.callback(id, payment, status);
    return { url: "/#wallet/" + encodeURIComponent(id) };
  }
  @Post("gateway/bkash/:id")
  async ipn(@Param("id") id: string, @Body() body: Input) {
    await this.wallet.callback(
      id,
      typeof body.paymentID === "string" ? body.paymentID : undefined,
      undefined,
    );
    return { received: true };
  }
  @Post("consultations/:id/book")
  async consult(
    @Headers("authorization") auth: HeaderValue,
    @Param("id") id: string,
  ) {
    return this.sales.bookConsultation(await this.student(auth), id);
  }
  @Post("wallet/method")
  async method(
    @Headers("authorization") auth: HeaderValue,
    @Body() body: Input,
  ) {
    return this.wallet.saveMethod(await this.walletOwner(auth), body);
  }
  @Post("wallet/withdrawals")
  async withdraw(
    @Headers("authorization") auth: HeaderValue,
    @Body() body: Input,
  ) {
    return this.wallet.withdraw(await this.walletOwner(auth), body.amount);
  }
  @Get("notices")
  async notices(@Headers("authorization") auth: HeaderValue) {
    return this.queries.notices(await this.walletOwner(auth));
  }
  @Post("notices/read")
  async readNotices(@Headers("authorization") auth: HeaderValue) {
    return this.queries.readNotices(await this.walletOwner(auth));
  }

  @Get("admin")
  async adminView(
    @Headers("authorization") auth: HeaderValue,
    @Query() filters: Input,
  ) {
    await this.auth.auth(auth, "admin");
    return this.queries.moderation(filters);
  }
  @Get("request-moderation")
  async requestModeration(@Headers("authorization") auth: HeaderValue) {
    await this.educator(auth);
    return this.queries.requestModeration();
  }
  @Get("admin/listings/:id/file")
  async reviewFile(
    @Headers("authorization") auth: HeaderValue,
    @Param("id") id: string,
  ) {
    await this.auth.auth(auth, "admin");
    return this.queries.reviewFile(id);
  }
  @Post("admin/listings/:id/:action")
  async listingAction(
    @Headers("authorization") auth: HeaderValue,
    @Param("id") id: string,
    @Param("action") action: string,
  ) {
    const actor = await this.auth.auth(auth, "admin");
    if (action === "approve") return this.sales.approve(id);
    if (action === "remove") return this.sales.cancel(actor.id, id, true);
    if (action === "dismiss-reports") return this.admin.dismissReports(id);
    throw new ForbiddenException();
  }
  @Post("admin/sellers/:id")
  async seller(
    @Headers("authorization") auth: HeaderValue,
    @Param("id") id: string,
    @Body() body: Input,
  ) {
    await this.auth.auth(auth, "admin");
    return this.admin.suspend(id, body.suspended === true);
  }
  @Post("admin/rules")
  async rules(
    @Headers("authorization") auth: HeaderValue,
    @Body() body: Input,
  ) {
    await this.auth.auth(auth, "admin");
    return this.admin.rules(body);
  }
  @Post("admin/requests/:id/:action")
  async requestAction(
    @Headers("authorization") auth: HeaderValue,
    @Param("id") id: string,
    @Param("action") action: string,
    @Body() body: Input,
  ) {
    if (action === "important") {
      await this.educator(auth);
      return this.demand.highlight(id);
    }
    await this.auth.auth(auth, "admin");
    if (action === "merge") return this.demand.merge(id, body.destination);
    if (action === "remove") return this.demand.remove(id);
    throw new ForbiddenException();
  }
  @Post("admin/disputes/:id")
  async resolve(
    @Headers("authorization") auth: HeaderValue,
    @Param("id") id: string,
    @Body() body: Input,
  ) {
    await this.auth.auth(auth, "admin");
    return this.sales.resolve(id, body.refund);
  }
  @Post("admin/withdrawals/:id/:action")
  async withdrawal(
    @Headers("authorization") auth: HeaderValue,
    @Param("id") id: string,
    @Param("action") action: string,
    @Body() body: Input,
  ) {
    await this.auth.auth(auth, "admin");
    if (!["approved", "paid", "rejected"].includes(action))
      throw new ForbiddenException();
    return this.wallet.markWithdrawal(id, action, body.reference);
  }
  @Get("admin/withdrawals/:id/destination")
  async destination(
    @Headers("authorization") auth: HeaderValue,
    @Param("id") id: string,
  ) {
    await this.auth.auth(auth, "admin");
    return this.wallet.payoutDestination(id);
  }
}

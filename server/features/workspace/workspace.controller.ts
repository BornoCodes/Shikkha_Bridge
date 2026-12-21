import { Body, Controller, Get, Headers, Post } from "@nestjs/common";
import { AuthService } from "../accounts/accounts.service";
import { WorkspaceService } from "./workspace.service";

@Controller("api")
export class WorkspaceController {
  constructor(
    private readonly authService: AuthService,
    private readonly service: WorkspaceService,
  ) {}
  @Get("workspace") async workspace(@Headers("authorization") auth?: string) {
    return {
      data: await this.service.workspace(
        await this.authService.auth(auth, "student"),
      ),
    };
  }

  @Post("workspace") async save(
    @Body() input: object,
    @Headers("authorization") auth?: string,
  ) {
    return this.service.save(
      await this.authService.auth(auth, "student"),
      input,
    );
  }
}

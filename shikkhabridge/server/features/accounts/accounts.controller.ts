import { Body, Controller, Get, Header, Headers, Post } from "@nestjs/common";
import { AuthService } from "./accounts.service";

@Controller("api")
export class AuthController {
  constructor(private readonly authService: AuthService) {}
  @Post("register") register(@Body() input: Record<string, unknown>) {
    return this.authService.register(input);
  }

  @Post("login") login(@Body() input: Record<string, unknown>) {
    return this.authService.login(input);
  }

  @Get("session")
  @Header("Cache-Control", "no-store")
  async profile(@Headers("authorization") auth?: string) {
    return this.authService.profile(await this.authService.auth(auth));
  }
}

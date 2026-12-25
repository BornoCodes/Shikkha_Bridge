import { Module } from "@nestjs/common";
import { AuthController } from "./accounts.controller";
import { AuthService } from "./accounts.service";
import { JwtModule } from "@nestjs/jwt";

const secret = process.env.JWT_SECRET;
if (!secret || secret.length < 32)
  throw new Error("Set JWT_SECRET to at least 32 characters.");

@Module({
  imports: [JwtModule.register({ secret, signOptions: { expiresIn: "12h" } })],
  controllers: [AuthController],
  providers: [AuthService],
  exports: [AuthService],
})
export class AccountsModule {}

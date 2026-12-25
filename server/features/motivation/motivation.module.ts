import { Module } from "@nestjs/common";
import { AccountsModule } from "../accounts/accounts.module";
import { MotivationController } from "./motivation.controller";
import { MotivationService } from "./motivation.service";

@Module({
  imports: [AccountsModule],
  controllers: [MotivationController],
  providers: [MotivationService],
  exports: [MotivationService],
})
export class MotivationModule { }


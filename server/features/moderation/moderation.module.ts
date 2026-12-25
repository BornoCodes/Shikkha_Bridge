import { Module } from "@nestjs/common";
import { ModerationController } from "./moderation.controller";
import { ModerationService } from "./moderation.service";
import { AccountsModule } from "../accounts/accounts.module";
import { MarketplaceModule } from "../marketplace/marketplace.module";
import { LessonsModule } from "../lessons/lessons.module";

@Module({
  imports: [AccountsModule, MarketplaceModule, LessonsModule],
  controllers: [ModerationController],
  providers: [ModerationService],
})
export class ModerationModule {}

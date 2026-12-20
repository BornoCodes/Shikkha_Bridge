import { Module } from "@nestjs/common";
import { ModerationController } from "./moderation.controller";
import { ModerationService } from "./moderation.service";
import { AccountsModule } from "../accounts/accounts.module";
import { MarketplaceModule } from "../marketplace/marketplace.module";

@Module({
  imports: [AccountsModule, MarketplaceModule],
  controllers: [ModerationController],
  providers: [ModerationService],
})
export class ModerationModule {}

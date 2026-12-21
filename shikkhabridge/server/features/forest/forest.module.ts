import { Module } from "@nestjs/common";
import { AccountsModule } from "../accounts/accounts.module";
import { LearningModule } from "../learning/learning.module";
import { ForestController } from "./forest.controller";
import { ForestService } from "./forest.service";

@Module({
  imports: [AccountsModule, LearningModule],
  controllers: [ForestController],
  providers: [ForestService],
})
export class ForestModule {}

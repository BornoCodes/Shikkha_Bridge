import { Module } from "@nestjs/common";
import { WorkspaceController } from "./workspace.controller";
import { WorkspaceService } from "./workspace.service";
import { AccountsModule } from "../accounts/accounts.module";
import { MotivationModule } from "../motivation/motivation.module";

@Module({
  imports: [AccountsModule, MotivationModule],
  controllers: [WorkspaceController],
  providers: [WorkspaceService],
})
export class WorkspaceModule { }

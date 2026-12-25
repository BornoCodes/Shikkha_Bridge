import { Module } from "@nestjs/common";
import { SuiteController } from "./suite.controller";

@Module({
  controllers: [SuiteController],
})
export class SuiteModule {}

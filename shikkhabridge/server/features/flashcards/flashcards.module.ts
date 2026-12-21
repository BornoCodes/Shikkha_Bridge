import { Module } from "@nestjs/common";
import { AccountsModule } from "../accounts/accounts.module";
import { FlashcardSource } from "./flashcard-source";
import { FlashcardsController } from "./flashcards.controller";
import { FlashcardsService } from "./flashcards.service";

@Module({
  imports: [AccountsModule],
  controllers: [FlashcardsController],
  providers: [FlashcardSource, FlashcardsService],
})
export class FlashcardsModule {}

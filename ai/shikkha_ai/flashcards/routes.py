from typing import Literal
import unicodedata

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field, ValidationError

from ..providers.gemini import GeminiUnavailable, generate_flashcards


router = APIRouter()


class FlashcardInput(BaseModel):
    transcript: str = Field(min_length=1, max_length=60000)
    title: str = Field(min_length=1, max_length=160)
    count: Literal[5, 10, 15, 20]


class FlashcardText(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    front: str = Field(min_length=1, max_length=180)
    back: str = Field(min_length=1, max_length=320)


class GroundedFlashcard(FlashcardText):
    evidence: str = Field(min_length=12, max_length=400)


class GeneratedDeck(BaseModel):
    cards: list[GroundedFlashcard] = Field(max_length=20)


def _match(text: str) -> str:
    return " ".join(unicodedata.normalize("NFKC", text).casefold().split())


def _distinct(text: str) -> str:
    return " ".join("".join(
        " " if unicodedata.category(char).startswith("P") else char
        for char in _match(text)
    ).split())


@router.post("/flashcards", response_model=list[FlashcardText])
async def flashcards(data: FlashcardInput):
    if not data.transcript.strip():
        raise HTTPException(400, "The selected lesson has no transcript.")
    try:
        output = await generate_flashcards(data.transcript, data.title, data.count)
        cards = GeneratedDeck.model_validate(output).cards
    except GeminiUnavailable as error:
        raise HTTPException(503, str(error)) from error
    except ValidationError as error:
        raise HTTPException(502, "Gemini returned an invalid flashcard response. Try generating again.") from error

    if len(cards) != data.count:
        raise HTTPException(400, "The source could not support that many distinct flashcards. Choose fewer cards or a longer lesson.")

    transcript = _match(data.transcript)
    fronts: set[str] = set()
    backs: set[str] = set()
    for card in cards:
        front, back = _distinct(card.front), _distinct(card.back)
        if not front or not back or front == back or front in fronts or back in backs:
            raise HTTPException(502, "Gemini returned duplicate or unclear flashcards. Try generating again.")
        if _match(card.evidence) not in transcript:
            raise HTTPException(502, "Gemini returned flashcards without matching transcript evidence. Try generating again.")
        fronts.add(front)
        backs.add(back)
    return [FlashcardText(front=card.front, back=card.back) for card in cards]

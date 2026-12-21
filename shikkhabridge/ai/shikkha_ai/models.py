from pydantic import BaseModel, Field


class StudyInput(BaseModel):
    transcript: str = Field(default="", max_length=60000)
    title: str = Field(default="", max_length=160)
    video: str = Field(default="", max_length=1000)
    start: int = Field(default=0, ge=0)
    end: int | None = Field(default=None, gt=0)
    minutes: int = Field(default=30, ge=5, le=180)
    performance: list[dict] = Field(default_factory=list, max_length=100)


class Question(BaseModel):
    prompt: str = Field(min_length=5, max_length=1000)
    options: list[str] = Field(min_length=4, max_length=4)
    correct: int = Field(ge=0, le=3)
    explanation: str = Field(min_length=5)
    timestamp: int = Field(ge=0)

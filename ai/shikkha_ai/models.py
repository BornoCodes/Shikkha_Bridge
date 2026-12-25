from pydantic import BaseModel, Field


class StudyInput(BaseModel):
    transcript: str = Field(default="", max_length=60000)
    title: str = Field(default="", max_length=160)
    summary: str = Field(default="", max_length=16000)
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


class ConceptItem(BaseModel):
    term: str = Field(min_length=1, max_length=160)
    explanation: str = Field(min_length=4, max_length=600)


class StructuredSummary(BaseModel):
    sessionOverview: str = Field(min_length=5, max_length=1200)
    keyTopics: list[str] = Field(default_factory=list, max_length=10)
    importantConcepts: list[ConceptItem] = Field(default_factory=list, max_length=10)
    keyTakeaways: list[str] = Field(default_factory=list, max_length=10)
    conclusion: str = Field(min_length=5, max_length=800)
    text: str = Field(default="", max_length=8000)


class AssignmentQuestion(BaseModel):
    id: str = Field(min_length=1, max_length=40)
    type: str = Field(pattern="^(mcq|true_false|short_answer|conceptual|application)$")
    prompt: str = Field(min_length=5, max_length=1200)
    marks: int = Field(ge=1, le=20)
    options: list[str] | None = None
    correctIndex: int | None = None
    expectedAnswer: str | None = None
    keywords: list[str] = Field(default_factory=list, max_length=12)
    explanation: str = Field(default="", max_length=1000)

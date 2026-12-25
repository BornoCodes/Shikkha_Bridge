from fastapi import FastAPI

from shikkha_ai.assessment.routes import router as assessment_router
from shikkha_ai.flashcards.routes import router as flashcards_router
from shikkha_ai.study_materials.routes import router as materials_router
from shikkha_ai.transcription.routes import router as transcription_router

app = FastAPI()


@app.get("/health")
def health():
    return {"ok": True}


app.include_router(transcription_router)
app.include_router(materials_router)
app.include_router(assessment_router)
app.include_router(flashcards_router)

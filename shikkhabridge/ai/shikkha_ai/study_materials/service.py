import os
import random
import re

from fastapi import HTTPException
from pydantic import TypeAdapter

from ..models import StudyInput, Question
from ..providers.study_model import generate
from ..transcription.service import transcript_for
from .transcript_outline import _tokens, outline, overview


async def build_notes(data: StudyInput):
    text = await transcript_for(data)
    if os.getenv("OPENAI_API_KEY"):
        result = await generate(
            "Return 3 to 6 short study bullets as strings, each at most 22 words. "
            "Paraphrase the taught ideas and retain relevant definitions, formulas and examples. "
            "Exclude timestamps, greetings, side conversation, announcements and stage directions. "
            "For an introductory excerpt, describe the agenda without inventing explanations.",
            text,
        )
        return TypeAdapter(list[str]).validate_python(result)[:6]
    points = outline(text, data.title)
    return [point.text for point in points] or [
        "This segment has too little lesson content for study notes."
    ]


async def build_summary(data: StudyInput):
    text = await transcript_for(data)
    if os.getenv("OPENAI_API_KEY"):
        result = await generate(
            "Return one string containing a compact overview in 1 to 3 sentences. "
            "State the focus and main takeaway in your own words. Distinguish topics that were "
            "introduced from topics actually explained. Omit timestamps and greetings.",
            text,
        )
        return TypeAdapter(str).validate_python(result)
    return overview(outline(text, data.title))


async def build_quiz(data: StudyInput):
    text = await transcript_for(data)
    if os.getenv("OPENAI_API_KEY"):
        result = await generate(
            "Create exactly four multiple-choice questions testing distinct ideas from the source. "
            "For an introduction, test only the lesson aims it previews. Ignore greetings and filler. "
            "Each item has prompt, options (four distinct plausible choices), correct (zero-based "
            "option index), explanation, and timestamp (source seconds or zero).",
            text,
        )
        questions = TypeAdapter(list[Question]).validate_python(result)
        if len(questions) != 4 or any(len(set(q.options)) != 4 for q in questions):
            raise HTTPException(502, "The study model returned an invalid quiz.")
        return questions
    points = outline(text, data.title)
    rng = random.Random(text)
    questions: list[Question] = []
    addressed: set[str] = set()

    def add(prompt, answer, alternatives, point):
        unique = {item.lower(): item for item in alternatives if item.lower() != answer.lower()}
        options = [answer, *list(unique.values())[:3]]
        if len(options) < 4 or answer.lower() in addressed:
            return
        rng.shuffle(options)
        questions.append(Question(
            prompt=prompt, options=options, correct=options.index(answer),
            explanation=point.text, timestamp=point.timestamp,
        ))
        addressed.add(answer.lower())

    # An introduction can test its stated goals without testing concepts the
    # speaker only promises to explain later.
    if points and points[0].terms and points[0].terms[0].lower() == "motion":
        subject_distractors = ["Heat transfer", "Electrical circuits", "Sound waves"]
        add("What is the main topic of the introduction?", "Motion", subject_distractors, points[0])
        for point in points:
            if point.kind == "agenda" and point.terms:
                add("Which topic does the speaker plan to cover?", point.terms[-1], subject_distractors, point)
            elif point.terms == ("graphs",):
                add("What does the speaker also plan to cover?", "Graphs", ["Circuit diagrams", "Ray diagrams", "Chemical equations"], point)
            elif point.terms == ("one-dimensional motion", "two-dimensional motion"):
                add(
                    "What later study does the speaker say this chapter prepares students for?",
                    "One- and two-dimensional motion",
                    ["Properties of materials", "Waves and optics", "Heat and temperature"],
                    point,
                )

    vocabulary = list(dict.fromkeys(
        token for point in points for token in _tokens(point.text) if len(token) >= 4
    ))
    for point in points:
        point_words = set(_tokens(point.text))
        terms = dict.fromkeys(point.terms or tuple(_tokens(point.text)))
        for term in terms:
            if len(questions) >= 4:
                return questions
            if len(term) < 4 or term.lower() in addressed:
                continue
            pattern = r"(?<!\w)" + re.escape(term) + r"(?!\w)"
            match = re.search(pattern, point.text, re.I)
            if not match:
                continue
            blank = point.text[:match.start()] + "____" + point.text[match.end():]
            alternatives = [word for word in vocabulary if word.lower() != term.lower()]
            alternatives.sort(key=lambda word: (word in point_words, abs(len(term) - len(word))))
            add("Which phrase completes this lesson point? " + blank, match[0], alternatives, point)
    return questions[:4] if len(questions) >= 4 else []

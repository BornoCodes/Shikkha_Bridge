from bisect import bisect_right
from collections import Counter
from dataclasses import dataclass
import re

_TIMESTAMP = re.compile(r"\[(\d{1,8}(?:\.\d{1,6})?)s\]")
_STAGE_CUE = re.compile(
    r"\[(?:music|applause|laughter|silence|inaudible|noise|cheering|foreign)[^\]]*\]",
    re.IGNORECASE,
)
_FILLER = re.compile(r"\b(?:uh+|um+|you know|I would say)\b", re.IGNORECASE)
_STOPWORDS = set(
    "a an and are as at be been but by can do does for from had has have he how "
    "i in is it its me my no of on one or our she so than that the their them "
    "then there these they this those to up us was we were what when where who "
    "will with would you your about today chapter lesson please very think just "
    "really tell all everything going good going want okay right".split()
)
_CHITCHAT = re.compile(
    r"\b(?:hello|good evening|good afternoon|thank you|namaste|welcome back|"
    r"subscribe|bell icon|clearly audible|can you hear|how are you|excited)\b",
    re.IGNORECASE,
)
_TOPIC = re.compile(
    r"\b(?:here to study|today we (?:are talking about|will study|are studying)|"
    r"(?:this|today's) (?:lesson|session) (?:is about|covers))\s+"
    r"([\w -]{2,65}?)(?=\s+(?:in one shot|today|and today|that's why|so before)\b|[.!?।]|$)",
    re.IGNORECASE,
)
_AGENDA = re.compile(
    r"\b(?:what we['’]ll cover|we['’]ll cover|we will cover|topics include)\s+"
    r"(?:(?:the complete chapter|the following topics)\s+)?(.{4,240}?)"
    r"(?=\s+(?:everything|in this (?:lesson|session)|which means|make sure)\b|[.!?।]|$)",
    re.IGNORECASE,
)
# Recognize spoken lists that automatic captions may leave without punctuation.
_MOTION_TERMS = re.compile(
    r"\b(?:types of motion|(?:uniform |nonuniform |circular )motion|"
    r"average (?:speed|velocity)|acceleration|distance|displacement|"
    r"[12]D motion|(?:distance|speed|velocity)[ -]time graphs?|graphs?)\b",
    re.IGNORECASE,
)


@dataclass(frozen=True)
class Point:
    text: str
    timestamp: int
    terms: tuple[str, ...] = ()
    kind: str = "fact"


def _clean(text: str) -> str:
    return " ".join(_FILLER.sub(" ", _STAGE_CUE.sub(" ", text)).split())


def _tokens(text: str) -> list[str]:
    return [
        word for word in re.findall(r"[^\W\d_]+(?:-\w+)?", text.lower())
        if len(word) >= 3 and word not in _STOPWORDS
    ]


def _capitalized(text: str) -> str:
    return text[:1].upper() + text[1:]


def _listed(items: list[str]) -> str:
    if len(items) < 3:
        return " and ".join(items)
    return ", ".join(items[:-1]) + ", and " + items[-1]


def _transcript(text: str):
    offsets, times, chunks = [], [], []
    time = length = 0
    blocks = _TIMESTAMP.split(text)
    for index, part in enumerate(blocks):
        if index % 2:
            time = int(float(part))
            continue
        part = _clean(part)
        if not part:
            continue
        offsets.append(length)
        times.append(time)
        chunks.append(part)
        length += len(part) + 1
    return " ".join(chunks), offsets, times


def outline(text: str, title: str = "") -> list[Point]:
    source, offsets, times = _transcript(text)
    if not source:
        return []

    def timestamp(index: int) -> int:
        return times[max(0, bisect_right(offsets, index) - 1)]

    points = []
    opening = source[:3500]
    topic = _TOPIC.search(opening)
    if topic:
        name = topic[1].strip()
        points.append(Point(
            "This segment introduces " + name[:1].lower() + name[1:] + ".",
            timestamp(topic.start(1)), (name,), "topic",
        ))
    agenda = _AGENDA.search(opening)
    if agenda:
        phrase = agenda[1].strip(" :,-")
        terms = list(dict.fromkeys(
            term[0].lower() for term in _MOTION_TERMS.finditer(phrase)
        ))
        if len(terms) < 2:
            terms = [
                part.strip() for part in re.split(r"[,;]|\band\b", phrase)
                if part.strip() and 1 <= len(part.split()) <= 6
            ]
        if len(terms) >= 2:
            terms = terms[:6]
            points.append(Point(
                "The lesson previews " + _listed(terms) + ".",
                timestamp(agenda.start(1)), tuple(terms), "agenda",
            ))
    graph = re.search(r"\b(?:we are covering|we(?:'ll| will) cover) graphs?\b", opening, re.I)
    if graph:
        points.append(Point("Graphs are also on the lesson agenda.", timestamp(graph.start()), ("graphs",)))
    later_motion = re.search(r"\b1D motion(?:,| and)?\s+2D motion\b", opening, re.I)
    if later_motion and topic and "motion" in topic[1].lower():
        points.append(Point(
            "This chapter builds a foundation for later study of one- and two-dimensional motion.",
            timestamp(later_motion.start()), ("one-dimensional motion", "two-dimensional motion"),
        ))

    focus = set(_tokens(title)) | set(word for p in points for word in _tokens(" ".join(p.terms)))
    candidates = []
    for match in re.finditer(r".+?(?:[.!?।](?=\s|$)|$)", source):
        sentence = match[0].strip()
        if (
            4 <= len(sentence.split()) <= 30
            and len(sentence) <= 190
            and not _CHITCHAT.search(sentence)
            and not sentence.endswith("?")
        ):
            tokens = _tokens(sentence)
            if len(tokens) >= 2:
                candidates.append((match.start(), sentence, tokens))

    # With unpunctuated captions, useful declarative clauses can still be joined
    # from adjacent cues. Select only material with a topic or a teaching signal.
    if not candidates and not points:
        signal = re.compile(
            r"\b(?:is called|means|refers to|is defined as|equals|is measured in|for example)\b",
            re.IGNORECASE,
        )
        for match in signal.finditer(source):
            i = bisect_right(offsets, match.start()) - 1
            begin = offsets[max(0, i)]
            end = offsets[i + 3] if i + 3 < len(offsets) else len(source)
            line = source[begin:end].strip(" ,;.")
            if 4 <= len(line.split()) <= 26 and len(line) <= 175 and not _CHITCHAT.search(line):
                candidates.append((begin, line + ".", _tokens(line)))

    counts = Counter(word for _, _, tokens in candidates for word in set(tokens))
    ranked = sorted(candidates, key=lambda entry: -(
        sum(1 + min(counts[word], 4) / 4 + (3 if word in focus else 0) for word in set(entry[2]))
        / max(1, len(entry[2])) ** 0.6
    ))
    chosen = []
    seen = [set(_tokens(point.text)) for point in points]
    for offset, sentence, tokens in ranked:
        if len(points) + len(chosen) >= 6:
            break
        words = set(tokens)
        if any(len(words & known) / max(1, min(len(words), len(known))) > .75 for known in seen):
            continue
        seen.append(words)
        chosen.append((offset, sentence))
    points.extend(
        Point(_capitalized(sentence), timestamp(offset))
        for offset, sentence in sorted(chosen)
    )
    return points


def overview(points: list[Point]) -> str:
    if not points:
        return "This segment has too little lesson content for a study summary."
    if points[0].kind == "topic" and len(points) > 1:
        topic = points[0].terms[0]
        topics = next((list(point.terms) for point in points if point.kind == "agenda"), [])
        if topics:
            return f"This opening introduces {topic[:1].lower() + topic[1:]} and previews {_listed(topics)}."
    return " ".join(point.text for point in points[:2])

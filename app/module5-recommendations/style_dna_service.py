"""
Module 5 — Style DNA profiler (FE-5.6, FR9.7).

The 5-question quiz definition lives HERE (single source of truth, exposed via GET /style-dna/quiz and mirrored by the
demo), so the frontend cannot drift out of sync. Scoring is tag-overlap across all personas — order-invariant, which
is what gives the >= 90 % repeat-consistency target (FE-5.9): the same answers always give the same persona.
"""

from collections import Counter
from dataclasses import dataclass

QUIZ = [
    {"q": "Pick a colour palette", "q_ur": "رنگوں کا انتخاب کریں", "opts": [
        {"t": "Soft pastels", "tags": ["romantic", "happy"]}, {"t": "Rich jewel tones", "tags": ["elegant", "bold"]},
        {"t": "Monochrome & neutrals", "tags": ["confident", "casual"]}, {"t": "Bold brights & prints", "tags": ["bold", "happy"]}]},
    {"q": "Your go-to occasion", "q_ur": "آپ کا پسندیدہ موقع", "opts": [
        {"t": "Everyday casual", "tags": ["casual", "happy"]}, {"t": "Formal events", "tags": ["confident", "elegant"]},
        {"t": "Parties & nights out", "tags": ["bold", "romantic"]}, {"t": "Traditional functions", "tags": ["elegant", "bold"]}]},
    {"q": "Silhouette you gravitate to", "q_ur": "آپ کو کون سا انداز پسند ہے", "opts": [
        {"t": "Flowy & relaxed", "tags": ["romantic", "casual"]}, {"t": "Fitted & structured", "tags": ["confident", "bold"]},
        {"t": "Layered & eclectic", "tags": ["bold", "happy"]}, {"t": "Classic & timeless", "tags": ["elegant", "confident"]}]},
    {"q": "Pick a fabric feel", "q_ur": "کپڑے کا احساس", "opts": [
        {"t": "Soft cotton & lawn", "tags": ["casual", "happy"]}, {"t": "Luxe silk & velvet", "tags": ["elegant", "romantic"]},
        {"t": "Bold prints & nets", "tags": ["bold", "happy"]}, {"t": "Minimal, clean textures", "tags": ["confident", "casual"]}]},
    {"q": "Your accessorising style", "q_ur": "ایکسیسریز کا انداز", "opts": [
        {"t": "Minimal, barely-there", "tags": ["confident", "casual"]}, {"t": "Statement pieces", "tags": ["bold", "elegant"]},
        {"t": "Traditional jewellery", "tags": ["elegant", "romantic"]}, {"t": "Mixed & modern", "tags": ["happy", "bold"]}]},
]
QUIZ_LENGTH = 5     # FR9.7 — "the quiz has exactly 5 questions"
assert len(QUIZ) == QUIZ_LENGTH

PERSONAS = [
    {"name": "Modern Minimalist", "tags": ["confident", "casual"], "desc": "Clean lines, neutral palettes, effortless everyday polish."},
    {"name": "Classic Elegant", "tags": ["elegant", "confident"], "desc": "Timeless silhouettes worn with quiet, self-assured polish."},
    {"name": "Boho Romantic", "tags": ["romantic", "happy"], "desc": "Soft, flowy, sentimental — dressing led by feeling, not trend."},
    {"name": "Eclectic Trendsetter", "tags": ["bold", "happy"], "desc": "Prints, colour and mixed textures — never afraid to stand out."},
    {"name": "Timeless Romantic", "tags": ["elegant", "romantic"], "desc": "Luxe fabrics and traditional detail, worn with quiet confidence."},
    {"name": "Bold Maximalist", "tags": ["bold", "confident"], "desc": "Structured, statement-making, unapologetically striking."},
]


@dataclass
class PersonaResult:
    name: str
    description: str
    top_tags: list


def score_answers(choices: list) -> PersonaResult:
    """choices: one option index (0-3) per question — validated, so a malformed request can't produce a persona."""
    if len(choices) != QUIZ_LENGTH:
        raise ValueError(f"The Style DNA quiz has exactly {QUIZ_LENGTH} questions; got {len(choices)} answers.")
    tag_lists = []
    for q, c in zip(QUIZ, choices):
        if not isinstance(c, int) or not 0 <= c < len(q["opts"]):
            raise ValueError("Answer index out of range.")
        tag_lists.append(q["opts"][c]["tags"])
    return score_quiz(tag_lists)


def score_quiz(answer_tag_lists: list) -> PersonaResult:
    counts = Counter(t for tags in answer_tag_lists for t in tags)
    # deterministic tie-break: persona list order — never random, so repeated runs agree
    ranked = sorted(enumerate(PERSONAS), key=lambda ip: (-sum(counts.get(t, 0) for t in ip[1]["tags"]), ip[0]))
    winner = ranked[0][1]
    top = [t for t, _ in sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))[:2]]
    return PersonaResult(name=winner["name"], description=winner["desc"], top_tags=top)

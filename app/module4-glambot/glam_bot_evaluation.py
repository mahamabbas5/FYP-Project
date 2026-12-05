"""
Module 4 — Glam Bot agent success benchmarks (FE-4.8, ACC-3, BO-12).

  Intent detection + routing accuracy     >= 90 %
  Urdu/English speech Word Error Rate     <= 20 %
  Human-evaluated response relevance      >= 85 %
  Session-context resolution accuracy     >= 90 %   (follow-ups like "show me the same in blue")

A release candidate is accepted only when ALL four are met. Run directly:
    python glam_bot_evaluation.py
The built-in sets below are a small SEED set so the pipeline runs end-to-end; replace them with the
project's labelled evaluation set (>= 200 utterances recommended) before reporting numbers in the FYP.
"""

import json
from typing import Callable, Iterable

TARGETS = {"intent_accuracy": 0.90, "wer": 0.20, "relevance": 0.85, "context_accuracy": 0.90}

# (utterance, expected intent) — English, Roman Urdu, Urdu script and mixed
INTENT_SET = [
    ("I want to try on a red lehenga", "try_on"), ("pehen kar dekhna hai ye gharara", "try_on"),
    ("sketch my dream outfit with gold embroidery", "sketch"), ("ایک اسکیچ بنائیں سبز شرارہ کا", "sketch"),
    ("show me hijab draping styles", "hijab"), ("مجھے حجاب ڈریپ کرنا سکھائیں", "hijab"),
    ("find a tailor near me", "vendor"), ("mujhe achha darzi chahiye", "vendor"), ("قریبی درزی بتائیں", "vendor"),
    ("my budget is 30000 for eid", "budget"), ("mera bajet 25000 hai", "budget"), ("میرا بجٹ 40000 ہے", "budget"),
    ("analyze my skin tone", "skin_tone"), ("which colors suit me", "skin_tone"), ("میرا اسکن ٹون بتائیں", "skin_tone"),
    ("I need a green lawn suit for Eid", "outfit_search"), ("shadi ke liye outfit dikhao", "outfit_search"),
    ("مجھے نیلا لہنگا چاہیے", "outfit_search"), ("looking for a party dress", "outfit_search"),
    ("what are my body measurements", "body"), ("take my measurement", "body"),
    ("take the style quiz", "style_dna"), ("what is my style dna", "style_dna"),
    ("show Khaadi collection", "brand"), ("sana safinaz storefront", "brand"),
    ("recommend something for my mood", "mood"), ("hello", "greeting"), ("السلام علیکم", "greeting"),
]

# (first message, follow-up, expected intent, expected entity key, expected entity value)
CONTEXT_SET = [
    ("show me a red lehenga", "show me the same in blue", "outfit_search", "color", "blue"),
    ("sketch a gharara", "same in silk", "sketch", "fabric", "silk"),
    ("I want a lehenga", "chiffon please", "outfit_search", "fabric", "chiffon"),
    ("try on a gown", "same in black", "try_on", "color", "black"),
    ("sketch a sharara", "lawn please", "sketch", "fabric", "lawn"),
]

# (reference transcript, Whisper hypothesis) — fill from real recordings of target speakers
WER_SET = [
    ("show me a red lehenga for eid", "show me a red lehenga for eid"),
    ("mujhe sasta darzi chahiye", "mujhe sasta darzi chahiye"),
    ("hijab draping styles dikhao", "hijab draping style dikhao"),
]


def word_error_rate(reference: str, hypothesis: str) -> float:
    r, h = reference.split(), hypothesis.split()
    d = [[0] * (len(h) + 1) for _ in range(len(r) + 1)]
    for i in range(len(r) + 1):
        d[i][0] = i
    for j in range(len(h) + 1):
        d[0][j] = j
    for i in range(1, len(r) + 1):
        for j in range(1, len(h) + 1):
            cost = 0 if r[i - 1] == h[j - 1] else 1
            d[i][j] = min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost)
    return d[len(r)][len(h)] / max(1, len(r))


def intent_accuracy(router, cases: Iterable = INTENT_SET) -> float:
    ok = 0
    cases = list(cases)
    for text, expected in cases:
        ctx = {"last_intent": None, "last_garment": None, "last_color": None, "last_fabric": None}
        ok += router.process_message(text, ctx).intent == expected
    return ok / len(cases)


def context_accuracy(router, cases: Iterable = CONTEXT_SET) -> float:
    ok = 0
    cases = list(cases)
    for first, follow, intent, key, value in cases:
        ctx = {"last_intent": None, "last_garment": None, "last_color": None, "last_fabric": None}
        router.process_message(first, ctx)
        r = router.process_message(follow, ctx)
        ok += (r.intent == intent and r.entities.get(key) == value and bool(r.entities.get("garment")))
    return ok / len(cases)


def mean_wer(pairs: Iterable = WER_SET) -> float:
    pairs = list(pairs)
    return sum(word_error_rate(r, h) for r, h in pairs) / len(pairs)


def relevance_score(ratings: Iterable[int], good_at_least: int = 4) -> float:
    """Human evaluators rate each final reply 1-5; relevance = share rated >= 4."""
    ratings = list(ratings)
    return sum(r >= good_at_least for r in ratings) / len(ratings) if ratings else 0.0


def run_release_gate(router, relevance_ratings: Iterable[int] = ()) -> dict:
    measured = {
        "intent_accuracy": intent_accuracy(router),
        "wer": mean_wer(),
        "relevance": relevance_score(relevance_ratings) if relevance_ratings else None,
        "context_accuracy": context_accuracy(router),
    }
    report = {}
    for k, target in TARGETS.items():
        v = measured[k]
        passed = None if v is None else (v <= target if k == "wer" else v >= target)
        report[k] = {"measured": None if v is None else round(v, 3), "target": target,
                     "comparator": "<=" if k == "wer" else ">=", "passed": passed}
    report["release_ready"] = all(r["passed"] for r in report.values() if isinstance(r, dict))
    return report


if __name__ == "__main__":
    import intent_router_rulebased as rb
    print(json.dumps(run_release_gate(rb, relevance_ratings=[5, 4, 4, 5, 3, 5, 4, 4, 5, 4]), indent=2))

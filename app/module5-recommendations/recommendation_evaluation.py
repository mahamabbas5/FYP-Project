"""
Module 5 — agent success benchmarks (FE-5.9, ACC-4, BO-12). Run:  python recommendation_evaluation.py

  NLP retrieval / personalised recommendation   Precision@5 >= 0.80
  Skin-tone classification                      macro-F1    >= 0.90   (needs a labelled face set — see skin_tone_macro_f1)
  Colour + mood-to-outfit relevance             >= 85 % evaluator-rated
  Style DNA repeat consistency                  >= 90 %
  Budget optimiser                              100 % of tested budgets satisfied
  Vendor matching                               NDCG@5 >= 0.80

The seed judgements below only prove the pipeline runs. Precision@5 / NDCG@5 seed labels are derived from catalogue
attributes, so they are partly circular — replace them with human-labelled relevance judgements before quoting numbers.
"""

import json
import math
import random
from typing import Iterable

import budget_optimizer_service as bud
import recommendation_service as rec
import style_dna_service as dna
import vendor_match_service as vm
from catalog_seed import CATALOG

TARGETS = {"precision_at_5": 0.80, "skin_macro_f1": 0.90, "color_mood_relevance": 0.85,
           "style_dna_consistency": 0.90, "budget_constraints": 1.00, "vendor_ndcg_at_5": 0.80}


def precision_at_k(ranked_ids: list, relevant: set, k: int = 5) -> float:
    """P@k, capped at the number of relevant items that exist (a query with only 3 relevant products cannot reach 5/5)."""
    k_eff = min(k, len(relevant)) or 1
    return sum(1 for i in ranked_ids[:k_eff] if i in relevant) / k_eff


def dcg(gains: list) -> float:
    return sum(g / math.log2(i + 2) for i, g in enumerate(gains))


def ndcg_at_k(ranked_ids: list, gains_by_id: dict, k: int = 5) -> float:
    ideal = dcg(sorted(gains_by_id.values(), reverse=True)[:k])
    return dcg([gains_by_id.get(i, 0) for i in ranked_ids[:k]]) / ideal if ideal else 0.0


def macro_f1(y_true: list, y_pred: list) -> float:
    labels = sorted(set(y_true) | set(y_pred))
    f1s = []
    for lab in labels:
        tp = sum(t == lab and p == lab for t, p in zip(y_true, y_pred))
        fp = sum(t != lab and p == lab for t, p in zip(y_true, y_pred))
        fn = sum(t == lab and p != lab for t, p in zip(y_true, y_pred))
        f1s.append(2 * tp / (2 * tp + fp + fn) if (2 * tp + fp + fn) else 0.0)
    return sum(f1s) / len(f1s)


# -------- seed judgements (REPLACE with human labels) --------
def _ids(pred):
    return {c["id"] for c in CATALOG if pred(c)}

SEARCH_SEED = [("wedding outfit", _ids(lambda c: "wedding" in c["occasion"])), ("eid", _ids(lambda c: "eid" in c["occasion"])),
               ("office wear", _ids(lambda c: "office" in c["occasion"])), ("party dress", _ids(lambda c: "party" in c["occasion"])),
               ("شادی", _ids(lambda c: "wedding" in c["occasion"])), ("casual summer", _ids(lambda c: "casual" in c["occasion"]))]


def eval_precision_at_5(profile=None) -> float:
    ps = []
    for q, relevant in SEARCH_SEED:
        ids = [s.catalog_id for s in rec.search_catalog(q, CATALOG, user_profile=profile, top_k=5)]
        ps.append(precision_at_k(ids, relevant))
    return sum(ps) / len(ps)


def eval_budget(n: int = 500, seed: int = 7) -> float:
    rng, ok = random.Random(seed), 0
    for _ in range(n):
        total, occ = rng.randint(bud.MIN_BUDGET, 800_000), rng.choice(list(bud.OCCASION_BOUNDS))
        p = bud.optimize_budget(total, occ)
        ok += p.planned_total == total and p.within_budget
    return ok / n


def eval_style_dna_consistency(n: int = 200, seed: int = 3) -> float:
    """Re-score the same answers with the question order shuffled — a stable profiler returns the same persona."""
    rng, same = random.Random(seed), 0
    for _ in range(n):
        choices = [rng.randrange(4) for _ in range(5)]
        base = dna.score_answers(choices).name
        tag_lists = [dna.QUIZ[i]["opts"][c]["tags"] for i, c in enumerate(choices)]
        rng.shuffle(tag_lists)
        same += dna.score_quiz(tag_lists).name == base
    return same / n


def eval_vendor_ndcg(vendors=None) -> float:
    """Seed ground truth: an expert would rank trusted, nearby vendors that specialise in the garment highest."""
    vendors = vendors or vm.SEED_VENDORS
    scores = []
    for item in CATALOG:
        gains = {v["id"]: (3 if item["category"] in v["specializations"] else 1) * (1 + (v["trust"] if v.get("trust") is not None else vm.UNRATED_TRUST) / 100)
                 / (1 + vm.distance_km(v) / 10) for v in vendors}
        ranked = [v["id"] for v in vm.match_vendors(item, vendors, 5)]
        scores.append(ndcg_at_k(ranked, gains))
    return sum(scores) / len(scores)


def skin_tone_macro_f1(y_true: Iterable, y_pred: Iterable) -> float:
    """Call with labels from the held-out Pakistani skin-tone test set."""
    return macro_f1(list(y_true), list(y_pred))


def run_release_gate(color_mood_ratings: Iterable[int] = (), skin_true=None, skin_pred=None) -> dict:
    r = list(color_mood_ratings)
    measured = {
        "precision_at_5": eval_precision_at_5(), "style_dna_consistency": eval_style_dna_consistency(),
        "budget_constraints": eval_budget(), "vendor_ndcg_at_5": eval_vendor_ndcg(),
        "color_mood_relevance": (sum(x >= 4 for x in r) / len(r)) if r else None,
        "skin_macro_f1": skin_tone_macro_f1(skin_true, skin_pred) if skin_true else None,
    }
    report = {k: {"measured": None if v is None else round(v, 3), "target": TARGETS[k], "passed": None if v is None else v >= TARGETS[k]}
              for k, v in measured.items()}
    report["release_ready"] = all(x["passed"] for x in report.values())
    return report


if __name__ == "__main__":
    print(json.dumps(run_release_gate(color_mood_ratings=[5, 4, 4, 5, 4, 3, 5, 4, 4, 5]), indent=2))

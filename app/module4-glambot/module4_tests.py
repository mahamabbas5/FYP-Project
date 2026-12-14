"""
Module 4 (Glam Bot): test and evaluation runner.  Put this file in the module4-glambot folder and run from there.

    python module4_tests.py unit                 Chapter 5.1  unit tests (no Ollama / DB needed)
    python module4_tests.py rules                Chapter 5.3  decision-table tests (no Ollama / DB needed)
    python module4_tests.py offline              Chapter 5.2  FT6 / FT4-6: behaviour with Ollama stopped (stop Ollama first)
    python module4_tests.py latency              PER-5: first-token and full-reply time (Ollama must be running)
    python module4_tests.py eval-intent  f.csv   ACC-3 intent accuracy      CSV columns: text,expected_intent
    python module4_tests.py eval-context f.csv   ACC-3 follow-up accuracy   CSV columns: first,follow,intent,key,value
    python module4_tests.py eval-wer     f.csv   ACC-3 word error rate      CSV columns: audio_path,reference
    python module4_tests.py eval-relevance f.csv ACC-3 relevance            CSV columns: rating (1-5), one per reply
"""
import csv
import os
import statistics
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
os.environ.setdefault("DATABASE_URL", "postgresql://x:x@localhost/x")  # never contacted by these tests

try:
    import chat_common as cc                  # noqa: E402
except ImportError:
    sys.exit("Run this from the module4-glambot folder (chat_common.py and intent_router_llm.py must be next to this file).")


class ev:  # built-in copies of the two metric functions, so glam_bot_evaluation.py is not needed
    @staticmethod
    def word_error_rate(reference, hypothesis):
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

    @staticmethod
    def relevance_score(ratings, good_at_least=4):
        ratings = list(ratings)
        return sum(x >= good_at_least for x in ratings) / len(ratings) if ratings else 0.0

RESULTS = []


def check(name, actual, expected):
    ok = actual == expected
    RESULTS.append(ok)
    print(f"[{'PASS' if ok else 'FAIL'}] {name}\n        expected={expected!r}\n        actual  ={actual!r}")


def summary():
    print(f"\n{sum(RESULTS)} / {len(RESULTS)} passed")
    return 0 if all(RESULTS) else 1


# --------------------------------------------------------------------------- 5.1 unit tests
def unit():
    import intent_router_llm as r
    E = cc.extract_entities
    e = E("show me a red chiffon lehnga")
    check("UT1.1 entities", (e["garment"], e["color"], e["fabric"]), ("lehenga", "red", "chiffon"))
    check("UT1.2 earliest colour wins", E("purple lehenga with blue dupatta")["color"], "purple")
    check("UT1.3 Urdu-digit budget", E("میرا بجٹ 40000 ہے")["budget"], 40000)
    check("UT1.4 budget with comma", E("my budget is 30,000 for eid")["budget"], 30000)
    check("UT1.5 brand", E("khaadi storefront")["brand"], "khaadi")

    def S(t, ctx=None):
        s = cc.score_intent(t, E(t), ctx or {})
        return s.key, s.confidence
    check("UT2.1 try_on", S("I want to try on a red lehenga")[0], "try_on")
    check("UT2.2 vendor", S("find a tailor near me")[0], "vendor")
    check("UT2.3 hijab", S("show me hijab draping styles")[0], "hijab")
    check("UT2.4 budget (Roman Urdu)", S("mera bajet 25000 hai")[0], "budget")
    check("UT2.5 greeting removed", S("hi, find me a tailor")[0], "vendor")
    check("UT2.6 no evidence", S("I need something"), (None, 0.0))
    check("UT2.8 session memory", S("chiffon please", {"last_intent": "outfit_search"})[0], "outfit_search")

    L = lambda t, h=None, ui="en": r.detect_reply_language(t, h or [], ui)  # noqa: E731
    check("UT3.1 English", L("I want a red lehenga for Eid"), "en")
    check("UT3.2 Roman Urdu", L("mujhe ek laal lehenga chahiye"), "roman")
    check("UT3.3 Urdu script", L("مجھے سرخ لہنگا چاہیے"), "ur")
    check("UT3.4 mixed", L("مجھے red lehenga چاہیے"), "ur")
    check("UT3.6 neutral word, Urdu UI", L("lehenga", ui="ur"), "ur")
    check("UT3.7 follow-up keeps Roman", L("red?", [{"role": "user", "content": "mujhe lehenga chahiye"}]), "roman")

    for t, exp in [("xyz", True), ("sdgsgesg", True), ("asdfgh", True), ("lehenga", False),
                   ("hi", False), ("thx", False), ("mujhe", False)]:
        check(f"UT4 gibberish({t!r})", r.looks_like_gibberish(t), exp)

    check("UT5.1 rupee symbol", r.clean_text("Price is ₹ 5000"), "Price is Rs 5000")
    check("UT5.2 INR", r.clean_text("Cost INR 3000"), "Cost Rs 3000")
    check("UT5.3 Indian rupees", r.clean_text("Indian rupees"), "Pakistani Rupees")
    check("UT5.5 WER identical", ev.word_error_rate("show me a red lehenga for eid", "show me a red lehenga for eid"), 0.0)
    check("UT5.6 WER 1 wrong in 4", ev.word_error_rate("hijab draping styles dikhao", "hijab draping style dikhao"), 0.25)
    check("UT5.7 WER 1 missing in 4", ev.word_error_rate("mujhe sasta darzi chahiye", "mujhe darzi chahiye"), 0.25)

    for t, exp in [("sketch a lehenga", True), ("ek white suit banao", True), ("make a black long frock", True),
                   ("خاکہ بنائیں", True), ("how do I make my outfit look slimmer?", False), ("hello", False)]:
        check(f"UT6 wants_sketch({t!r})", r.wants_sketch(t), exp)
    check("UT6.7 consent texts <= 100 words",
          all(len(x.split()) <= 100 for v in cc.CONSENT_TEXT.values() for x in v.values()), True)
    return summary()


# --------------------------------------------------------------------------- 5.3 decision tables
def rules():
    import intent_router_llm as r
    H = [{"role": "user", "content": "make a red lehenga"}]
    plan = lambda *a: r._plan(*a)[:2]  # noqa: E731
    check("BR1.1 explicit, no details -> ask", r._plan("design a dress", [], False, False, False)[0], "chat")
    check("BR1.2 explicit + details -> sketch", plan("sketch a red lehenga", [], False, False, False), ("sketch", ["dress_sketch"]))
    check("BR1.3 explicit + try-on", plan("sketch a red lehenga and let me try it on", [], False, False, False),
          ("sketch", ["dress_sketch", "virtual_tryon"]))
    check("BR1.4 try-on, no subject", r._plan("I want to try on", [], False, False, False)[2] is not None, True)
    check("BR1.5 try-on + garment", plan("try on a red lehenga", [], False, False, False), ("chat", ["virtual_tryon"]))
    check("BR1.6 photo + change", plan("try this in black with full bazu", [], True, False, False),
          ("sketch", ["dress_sketch", "virtual_tryon"]))
    check("BR1.7 photo + change + last sketch", plan("try this in black with full bazu", [], True, False, True),
          ("chat", ["virtual_tryon"]))
    check("BR1.8 photo, no change", plan("try this on me", [], True, False, False), ("chat", ["virtual_tryon"]))
    check("BR1.9 plain question -> maybe", plan("what colour suits a wedding?", [], False, False, False)[0], "maybe")
    check("BR1.x details in recent message", plan("make it for me please sketch", H, False, False, False)[0], "sketch")

    for t, exp in [("find a tailor near me", "tailor_discovery"), ("recommend some options for eid", "recommendation"),
                   ("my budget is 30000", "budget_optimizer"), ("hijab styles please", "hijab_styling"),
                   ("analyze my skin tone", "skin_tone"), ("what are my body measurements", "body_measurement"),
                   ("show Khaadi collection", "brand_storefront"), ("my style", None), ("hello", None)]:
        check(f"BR3 card({t!r})", r._route_module(t, False)[1], exp)
    return summary()


# --------------------------------------------------------------------------- FT6: Ollama stopped
def offline():
    import intent_router_llm as r
    print("Stop Ollama first (quit the Ollama app).\n")

    def run(text, ui="en"):
        evs = list(r.respond_stream(text, [], None, ui, False, None))
        return [e for e in evs if e["type"] == "final"][0]
    f = run("what suits me for a wedding?")
    check("FT6.1 English offline message", (f["intent"], f["language"]), ("error", "en"))
    f = run("mujhe shadi ke liye kya pehnna chahiye")
    check("FT6.2 Roman Urdu offline message", (f["intent"], f["language"]), ("error", "roman"))
    f = run("مجھے شادی کے لیے کیا پہننا چاہیے")
    check("FT6.3 Urdu offline message", (f["intent"], f["language"]), ("error", "ur"))
    f = run("xyz")
    check("FT1.6 meaningless input", f["intent"], "unclear")
    return summary()


# --------------------------------------------------------------------------- latency (live)
def latency():
    import intent_router_llm as r
    prompts = ["What colour dupatta goes with a maroon lehenga?", "Mehndi ke liye kya pehnoon?",
               "شادی کے لیے کون سا رنگ اچھا لگے گا؟"] * 4
    r.warm_up()
    first, total = [], []
    for p in prompts:
        t0 = time.time(); t_first = None
        for e in r.respond_stream(p, [], None, "en", False, None):
            if e["type"] == "token" and t_first is None:
                t_first = time.time() - t0
        total.append(time.time() - t0); first.append(t_first or total[-1])
    pct = lambda xs, q: sorted(xs)[min(len(xs) - 1, int(q * len(xs)))]  # noqa: E731
    print(f"n={len(prompts)}  first token: median {statistics.median(first):.1f}s  p95 {pct(first, .95):.1f}s")
    print(f"           full reply : median {statistics.median(total):.1f}s  p95 {pct(total, .95):.1f}s")
    print("PER-5 needs 95% of replies within 5 s on the exhibition hardware.")


# --------------------------------------------------------------------------- ACC-3 evaluation
def _rows(path):
    with open(path, newline="", encoding="utf-8-sig") as f:
        return list(csv.DictReader(f))


def eval_intent(path):
    rows, bad = _rows(path), []
    for x in rows:
        s = cc.score_intent(x["text"], cc.extract_entities(x["text"]), {})
        if s.key != x["expected_intent"]:
            bad.append((x["text"], x["expected_intent"], s.key, s.confidence))
    acc = 1 - len(bad) / len(rows)
    print(f"intent accuracy {acc:.3f} ({len(rows) - len(bad)}/{len(rows)})  target >= 0.90  ->", "PASS" if acc >= .9 else "FAIL")
    for b in bad:
        print("  miss:", b)


def eval_context(path):
    rows, ok = _rows(path), 0
    for x in rows:
        s1 = cc.score_intent(x["first"], cc.extract_entities(x["first"]), {})
        s2 = cc.score_intent(x["follow"], cc.extract_entities(x["follow"]), {"last_intent": s1.key})
        e2 = cc.extract_entities(x["follow"])
        good = s2.key == x["intent"] and e2.get(x["key"]) == x["value"]
        ok += good
        if not good:
            print("  miss:", x, "->", s2.key, e2)
    acc = ok / len(rows)
    print(f"context accuracy {acc:.3f} ({ok}/{len(rows)})  target >= 0.90  ->", "PASS" if acc >= .9 else "FAIL")


def eval_wer(path):
    import voice_service
    rows, wers = _rows(path), []
    for x in rows:
        hyp = voice_service.transcribe(x["audio_path"], "ur")["text"]
        w = ev.word_error_rate(x["reference"], hyp)
        wers.append(w)
        print(f"  WER {w:.2f}  ref={x['reference']!r}  hyp={hyp!r}")
    m = sum(wers) / len(wers)
    print(f"mean WER {m:.3f} over {len(wers)} clips  target <= 0.20  ->", "PASS" if m <= .2 else "FAIL")


def eval_relevance(path):
    ratings = [int(x["rating"]) for x in _rows(path)]
    s = ev.relevance_score(ratings)
    print(f"relevance {s:.3f} over {len(ratings)} replies  target >= 0.85  ->", "PASS" if s >= .85 else "FAIL")


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    table = {"unit": unit, "rules": rules, "offline": offline, "latency": latency}
    arg = {"eval-intent": eval_intent, "eval-context": eval_context, "eval-wer": eval_wer, "eval-relevance": eval_relevance}
    if cmd in table:
        sys.exit(table[cmd]() or 0)
    elif cmd in arg and len(sys.argv) > 2:
        arg[cmd](sys.argv[2])
    else:
        print(__doc__)

"""The server (the bundle + advice.py) gives the same results as the browser fallback (src/lib).

parity_cases.json is written from the TypeScript code by scripts/make-parity-cases.ts. The browser's OLS uses the
same coefficients as the bundle (src/model.json), so results agree to floating-point precision.
"""

import json

from advice import advise
from conftest import BACKEND
from main import BUNDLE

CASES = json.loads((BACKEND / "tests" / "parity_cases.json").read_text(encoding="utf-8"))["cases"]
TOL = 1e-6


def test_the_cases_cover_both_modes_and_every_suggestion():
    assert len(CASES) >= 900
    assert {c["mode"] for c in CASES} == {"exact", "labfree"}
    assert {c["refer"] for c in CASES} == {None, True, False}
    assert {i[0] for c in CASES for i in c["items"]} == {
        "sbpSevere", "sbpHigh", "sbpRaised", "tcHigh", "tcBorderline", "tcTest", "dm",
        "bmiObeseHigh", "bmiObese", "bmiOver", "bmiUnder", "combined",
    }


def close(a, b):
    return abs(a - b) <= TOL


def test_server_matches_the_browser():
    failures = []
    for c in CASES:
        a = advise(BUNDLE, c["x"])
        p = []
        if a["mode"] != c["mode"] or not close(a["score"], c["score"]) or not close(a["base"], c["base"]):
            p.append(f"mode/score/base {a['mode']} {a['score']} {a['base']} vs {c['mode']} {c['score']} {c['base']}")
        if (a["interval"] is None) != (c["interval"] is None) or (a["interval"] and not all(map(close, a["interval"], c["interval"]))):
            p.append(f"interval {a['interval']} vs {c['interval']}")
        if (a["refer"], a["band"], a["level"], a["healthy"]) != (c["refer"], c["band"], c["level"], c["healthy"]):
            p.append(f"refer/band/level/healthy {(a['refer'], a['band'], a['level'], a['healthy'])} vs {(c['refer'], c['band'], c['level'], c['healthy'])}")
        if [q["factor"] for q in a["parts"]] != [q[0] for q in c["parts"]] or not all(close(q["value"], r[1]) for q, r in zip(a["parts"], c["parts"])):
            p.append(f"parts {a['parts']} vs {c['parts']}")
        if [i["id"] for i in a["items"]] != [i[0] for i in c["items"]]:
            p.append(f"items {[i['id'] for i in a['items']]} vs {[i[0] for i in c['items']]}")
        else:
            for i, (_, shap, gain) in zip(a["items"], c["items"]):
                if not close(i["shap"], shap) or (i["gain"] is None) != (gain is None) or (gain is not None and not close(i["gain"], gain)):
                    p.append(f"item {i['id']}: {i['shap']}, {i['gain']} vs {shap}, {gain}")
        if p:
            failures.append((c["x"], p))
    assert not failures, f"{len(failures)} of {len(CASES)} cases differ, e.g. {failures[:3]}"

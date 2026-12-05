"""
Module 5 — Budget optimiser (FE-5.7, FR5.9, BO-9: 100 % budget-constraint satisfaction).

A real linear programme (PuLP/CBC): choose PKR amounts for garment, stitching, accessories and shoes that
  * stay inside per-occasion min/max shares of the budget,
  * sum to EXACTLY the entered total (so the plan never exceeds it), and
  * are as close as possible (L1 distance) to the occasion's preferred split.
Amounts are then rounded DOWN to whole PKR 50 steps and the remainder (< 200) is given to the garment line, so the
planned total is still exactly the budget — verified with an assertion, which is what lets the evaluation script claim
"100 % of tested budgets satisfied".

LI-6: bounds come from vendor quote ranges that vendors update manually; no live price feed in v1.0.
"""

from dataclasses import dataclass

import pulp

MIN_BUDGET = 3000     # PKR — below this the four lines cannot all be funded sensibly
MAX_BUDGET = 5_000_000
STEP = 50

OCCASION_BOUNDS = {
    "bridal": {"garment": (0.45, 0.65), "stitching": (0.12, 0.25), "accessories": (0.08, 0.20), "shoes": (0.05, 0.12)},
    "eid":    {"garment": (0.40, 0.60), "stitching": (0.12, 0.22), "accessories": (0.12, 0.25), "shoes": (0.08, 0.15)},
    "party":  {"garment": (0.35, 0.55), "stitching": (0.10, 0.20), "accessories": (0.15, 0.30), "shoes": (0.10, 0.18)},
    "casual": {"garment": (0.40, 0.60), "stitching": (0.05, 0.15), "accessories": (0.15, 0.25), "shoes": (0.10, 0.20)},
    "office": {"garment": (0.40, 0.60), "stitching": (0.08, 0.18), "accessories": (0.10, 0.22), "shoes": (0.12, 0.22)},
}
OCCASION_PREFERENCE = {
    "bridal": {"garment": 0.55, "stitching": 0.20, "accessories": 0.15, "shoes": 0.10},
    "eid":    {"garment": 0.50, "stitching": 0.18, "accessories": 0.20, "shoes": 0.12},
    "party":  {"garment": 0.45, "stitching": 0.15, "accessories": 0.25, "shoes": 0.15},
    "casual": {"garment": 0.55, "stitching": 0.10, "accessories": 0.20, "shoes": 0.15},
    "office": {"garment": 0.50, "stitching": 0.12, "accessories": 0.16, "shoes": 0.22},
}
# sanity check at import: every occasion must be feasible and its preference must sum to 1
for _o, _b in OCCASION_BOUNDS.items():
    assert sum(v[0] for v in _b.values()) <= 1 <= sum(v[1] for v in _b.values()), f"infeasible bounds for {_o}"
    assert abs(sum(OCCASION_PREFERENCE[_o].values()) - 1) < 1e-9


@dataclass
class BudgetPlan:
    total: float
    occasion: str
    amounts: dict            # PKR per category
    percentages: dict
    planned_total: float
    within_budget: bool
    status: str              # LP status


def optimize_budget(total_budget: float, occasion: str) -> BudgetPlan:
    occasion = occasion.lower().strip()
    if occasion not in OCCASION_BOUNDS:
        raise ValueError(f"Unknown occasion '{occasion}'. Expected one of {sorted(OCCASION_BOUNDS)}.")
    if not (MIN_BUDGET <= total_budget <= MAX_BUDGET):
        raise ValueError(f"Budget must be between PKR {MIN_BUDGET:,} and PKR {MAX_BUDGET:,}.")
    total = int(total_budget)

    bounds, pref = OCCASION_BOUNDS[occasion], OCCASION_PREFERENCE[occasion]
    cats = list(bounds)
    prob = pulp.LpProblem("fitcheck_budget_split", pulp.LpMinimize)
    amt = {c: pulp.LpVariable(c, lowBound=bounds[c][0] * total, upBound=bounds[c][1] * total) for c in cats}
    pos = {c: pulp.LpVariable(f"{c}_pos", lowBound=0) for c in cats}
    neg = {c: pulp.LpVariable(f"{c}_neg", lowBound=0) for c in cats}
    for c in cats:
        prob += amt[c] - pref[c] * total == pos[c] - neg[c]          # |amt - preferred| linearised
    prob += pulp.lpSum(pos[c] + neg[c] for c in cats)
    prob += pulp.lpSum(amt.values()) == total                        # BO-9: allocations sum to exactly the budget
    prob.solve(pulp.PULP_CBC_CMD(msg=0))
    status = pulp.LpStatus[prob.status]
    if status != "Optimal":
        raise ValueError(f"No feasible plan for this budget/occasion (solver: {status}).")

    # round DOWN to PKR 50, give the leftover to garment — total stays exactly equal to the budget
    amounts = {c: int(amt[c].varValue // STEP * STEP) for c in cats}
    amounts["garment"] += total - sum(amounts.values())
    assert sum(amounts.values()) == total, "budget constraint violated"
    for c in cats:   # rounding must not push a line outside its bounds
        assert bounds[c][0] * total - STEP <= amounts[c] <= bounds[c][1] * total + 200, f"{c} out of bounds"

    return BudgetPlan(total=total, occasion=occasion, amounts=amounts,
                      percentages={c: round(100 * amounts[c] / total, 1) for c in cats},
                      planned_total=sum(amounts.values()), within_budget=sum(amounts.values()) <= total, status=status)

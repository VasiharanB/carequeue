"""Points an admin at today's numbers. Gemini picks which measured facts to show first.

It never writes a number, a cause or a comparison of doctors. Each insight is a
metric from the overview page with a careful question to look into.
"""

from typing import Literal, get_args

from pydantic import BaseModel, ConfigDict, Field

from . import provider

MOST = 3
CHECKS = {
    "longest_delay": ["notice_current", "clashing_patients"],
    "clashes_now": ["clashing_patients", "free_slots"],
    "typical_wait": ["wait_expected"],
    "moves": ["open_moves"],
    "help_today": ["open_help"],
    "missed_now": ["call_method"],
    "waiting_now": ["spread"],
    "seen_today": ["spread"],
}
Evidence = Literal["longest_delay", "clashes_now", "typical_wait", "moves", "help_today", "missed_now",
                   "waiting_now", "seen_today"]
QUESTIONS = ["overview", *get_args(Evidence)]


class Insight(BaseModel):
    model_config = ConfigDict(extra="forbid")
    evidence: Evidence
    check: str


class Insights(BaseModel):
    model_config = ConfigDict(extra="forbid")
    insights: list[Insight] = Field(min_length=1, max_length=MOST)


TASK = provider.Task(
    "operations",
    "You help an admin of a fictional clinic decide which of today's measured numbers to look at first. You receive a "
    f"question and facts, each with an evidence key, a value and allowed checks. Return one to {MOST} different "
    "insights, most useful first: an evidence key from the facts and one of that fact's own checks. If the question "
    "is an evidence key, put it first. Never invent a key, number, cause, trend or judgement about a person. "
    "Return only the required structure.",
    Insights,
    512,
)


def measure(report):
    """The overview page's own figures, by evidence key. None means nothing was measured."""
    rows = report["doctors"]
    longest = max((r["delay_minutes"] for r in rows), default=0)
    total = lambda field: sum(r[field] for r in rows)  # noqa: E731
    return {
        # Every doctor with the same longest delay is named, so a tie is never hidden.
        "longest_delay": {"value": longest, "doctors": [r["doctor"] for r in rows if longest and r["delay_minutes"] == longest]},
        "clashes_now": {"value": report["clashes"]},
        "typical_wait": {"value": report["median_wait"]},
        "moves": {"value": report["moves_confirmed"], "of": report["moves_requested"]},
        "help_today": {"value": report["help_requests"]},
        "missed_now": {"value": total("missed")},
        "waiting_now": {"value": total("waiting")},
        "seen_today": {"value": total("seen")},
    }


def explain(load, question, now):
    facts = measure(load())

    def answer(facts, picks, **meta):
        insights = [{"evidence": e, "check": check, **facts[e]} for e, check in picks]
        return provider.reply("en", {"question": question, "as_of": now(), "insights": insights}, **meta)

    def local(facts):
        first = [question] if question in facts else []
        rest = [e for e in facts if e not in first and (facts[e]["value"] or facts[e].get("of"))]
        return [(e, CHECKS[e][0]) for e in (first + rest)[:MOST]]

    if question in facts and facts[question]["value"] is None:
        return answer(facts, [(question, CHECKS[question][0])], reason="no_data")
    if not any(f["value"] or f.get("of") for f in facts.values()):
        return answer(facts, local(facts), reason="no_data")
    sent = {
        "question": question,
        "facts": [
            {"evidence": e, "checks": CHECKS[e], **{k: v for k, v in f.items() if k != "doctors"}}
            for e, f in facts.items() if f["value"] is not None
        ],
    }
    try:
        picks = [(i.evidence, i.check) for i in provider.ask(TASK, sent).insights]
    except provider.Unavailable as error:
        return answer(facts, local(facts), reason=error.reason)
    fresh = measure(load())
    if fresh != facts:
        return answer(fresh, local(fresh), reason="changed")
    allowed = {f["evidence"] for f in sent["facts"]}
    good = (
        len({e for e, _ in picks}) == len(picks)
        and all(e in allowed and check in CHECKS[e] for e, check in picks)
        and (question == "overview" or picks[0][0] == question)
    )
    if not good:
        return answer(facts, local(facts), reason=provider.refused(TASK))
    return answer(facts, picks, source="gemini", sent=sent)

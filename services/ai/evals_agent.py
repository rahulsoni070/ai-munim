"""How good is the agent? 20 questions, checked by code.

    cd services/ai
    python evals_agent.py --check-set    checks the questions only: no AI, no key
    python evals_agent.py                the real run. Needs LLM_API_KEY. Saves evals/results/agent-<model>.json

A question passes only if the right number, name, GST rate or proposal is in the answer.
Nothing is written to the shop: the agent can only propose.
"""
import json
import re
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import psycopg

from app import agent, tracing
from app.auth import User
from app.db import pool, read_shop
from app.llm import ModelDown, Usage
from app.settings import get_settings
from app.sql_guard import guard_sql

EVALS = Path(__file__).resolve().parents[2] / "evals"
PAUSE = 15  # seconds. A free key allows only a few calls a minute


def demo_user() -> User:
    with psycopg.connect(get_settings().database_url) as db:
        row = db.execute(
            "SELECT u.id, m.shop_id FROM users u JOIN memberships m ON m.user_id = u.id WHERE u.email = 'demo@aimunim.example'"
        ).fetchone()
    if not row:
        raise SystemExit("The demo shop is missing. Run: python db/seeds/seed.py")
    return User(user_id=str(row[0]), shop_id=str(row[1]), role="owner")


def true_values(user: User, question: dict) -> list:
    with read_shop(user.shop_id) as db:
        rows = db.execute(guard_sql(question["truth"])).fetchall()
    if not question.get("all_rows"):
        rows = rows[:1]
    return [value for row in rows for value in row.values()]


def contains(answer: dict, value) -> bool:
    """Is this value in the sentence or in a table?"""
    seen = answer["reply"] + " " + json.dumps([c.get("rows", []) for c in answer["cards"]], ensure_ascii=False)
    if isinstance(value, str):
        return re.search(rf"(?<!\w){re.escape(value.lower())}(?!\w)", seen.lower()) is not None
    return round(float(value), 2) in agent.numbers_in(seen)


def problem_with(user: User, question: dict, answer: dict) -> str | None:
    if "truth" in question:
        missing = [str(v) for v in true_values(user, question) if not contains(answer, v)]
        return f"missing: {', '.join(missing)}" if missing else None
    if "gst" in question:
        rates = {e["gstPercent"] for c in answer["cards"] if c["type"] == "gst" for e in c["entries"]}
        return None if rates == {question["gst"]} else f"wanted {question['gst']}%, got {sorted(rates)}"
    if "propose" in question:
        want = dict(question["propose"])
        tool = want.pop("tool")
        for proposal in answer["proposals"]:
            args = {k: v.lower() if isinstance(v, str) else v for k, v in proposal["args"].items()}
            if proposal["tool"] == tool and all(args.get(k) == v for k, v in want.items()):
                return None
        return f"wanted {question['propose']}, got {answer['proposals']}"
    return "it should use no tool here" if answer["cards"] or answer["proposals"] else None


def main():
    questions = json.loads((EVALS / "agent-20.json").read_text())["questions"]
    user = demo_user()

    if "--check-set" in sys.argv:
        for q in questions:
            if "truth" in q:
                values = true_values(user, q)
                assert values and None not in values, f"no true answer for: {q['ask']}"
                print(f"  {q['ask']}  ->  {', '.join(map(str, values))}")
        print(f"The set is fine: {len(questions)} questions. The AI was not used.")
        return

    model = get_settings().llm_model
    if not get_settings().llm_api_key:
        raise SystemExit("LLM_API_KEY is empty, so there is nothing to test.")
    results = []
    for number, q in enumerate(questions, 1):
        usage, started = Usage(), time.time()
        with tracing.step(f"eval {number}", "evaluator", input=q["ask"]) as trace:
            try:
                answer = agent.chat(user, q["ask"], [], usage)
                problem = problem_with(user, q, answer)
            except ModelDown as error:
                answer, problem = {"reply": ""}, f"no answer from the AI: {error}"
            trace.update(output=problem or "pass")
        results.append({
            "ask": q["ask"], "pass": problem is None, "reply": answer["reply"], "seconds": round(time.time() - started, 1),
            "models": sorted({c["model"] for c in usage.calls if c["ok"]}), "tokens": sum(c["input"] + c["output"] for c in usage.calls),
            **({"problem": problem} if problem else {}),
        })
        print("  ok  " if problem is None else " MISS ", q["ask"], f"({problem})" if problem else "")
        if number < len(questions):
            time.sleep(PAUSE)
    tracing.send_now()

    passed = sum(r["pass"] for r in results)
    report = {"engine": f"{model} (Python agent)", "date": datetime.now(timezone.utc).isoformat(), "passed": passed, "total": len(results), "results": results}
    file = EVALS / "results" / f"agent-{re.sub(r'[^a-z0-9.]+', '-', model.lower())}.json"
    file.parent.mkdir(exist_ok=True)
    file.write_text(json.dumps(report, indent=1, ensure_ascii=False, default=str) + "\n")
    print(f"\n{passed} of {len(results)} correct. Model: {model}. Saved {file.relative_to(EVALS.parent)}")


if __name__ == "__main__":
    try:
        main()
    finally:
        pool().close()

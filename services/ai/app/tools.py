"""The agent's tools.

    READ     run_sql, search_gst                         run here, read-only
    APP      make_reminders                              Express makes the links (it needs phone numbers,
                                                         and those never go to the AI)
    PROPOSE  propose_sale, propose_payment, propose_stock   saved NOWHERE. Express shows an Approve card.

Every tool returns text for the AI. It may also add cards or proposals for the screen.
"""
import json
from datetime import date
from decimal import Decimal
from typing import Literal

import psycopg
from pydantic import BaseModel, Field, ValidationError

from .auth import User
from .db import read_shop
from .gst import search_gst
from .sql_guard import SqlRefused, guard_sql

Name = Field(min_length=1, max_length=80)


class RunSql(BaseModel):
    """Read the shop's data with one PostgreSQL SELECT. Use it for every number: sales, best sellers, udhaar, stock, prices."""

    sql: str = Field(max_length=4000)
    title: str = Field(max_length=100, description="Short heading for the result, in the user's language, without numbers")


class SearchGst(BaseModel):
    """Search the official Indian GST list. Returns numbered entries."""

    goods: str = Field(max_length=100, description="The goods in simple English, like 'biscuits' or 'toilet soap'")


class MakeReminders(BaseModel):
    """Show WhatsApp udhaar reminder buttons, for one customer or for everyone above an amount."""

    customer: str | None = None
    min_rupees: float | None = Field(default=None, gt=0)


class Item(BaseModel):
    name: str = Name
    qty: float = Field(gt=0, le=100_000)
    amount_rupees: float | None = Field(default=None, ge=0, le=1_000_000, description="For the whole line. null if the user wrote no price")


class ProposeSale(BaseModel):
    """Prepare a bill for the user to approve."""

    items: list[Item] = Field(min_length=1, max_length=50)
    customer: str | None = None
    payment: Literal["cash", "upi", "udhaar"] = "cash"


class ProposePayment(BaseModel):
    """Prepare an udhaar payment for the user to approve."""

    customer: str = Name
    amount_rupees: float | None = Field(default=None, gt=0, le=1_000_000)
    paid_all: bool = Field(default=False, description="true only if the user says they cleared everything")


class ProposeStock(BaseModel):
    """Prepare new stock of one item for the user to approve."""

    item: str = Name
    qty: float = Field(gt=0, le=100_000)


TOOLS: dict[str, type[BaseModel]] = {
    "run_sql": RunSql,
    "search_gst": SearchGst,
    "make_reminders": MakeReminders,
    "propose_sale": ProposeSale,
    "propose_payment": ProposePayment,
    "propose_stock": ProposeStock,
}
# The names Express uses for the same steps (see TOOLS in tools.js).
EXPRESS_NAME = {
    "make_reminders": "make_reminders",
    "propose_sale": "record_sale",
    "propose_payment": "record_payment",
    "propose_stock": "add_stock",
}

# What we tell the AI model about the tools. The docstring above becomes the description.
TOOL_SPECS = [
    {"type": "function", "function": {"name": name, "description": tool.__doc__, "parameters": tool.model_json_schema()}}
    for name, tool in TOOLS.items()
]


def run_tool(user: User, name: str, raw_args: str) -> dict:
    """Run one tool. A mistake is not a crash: it goes back to the AI as text, so it can try again."""
    if name not in TOOLS:
        return {"text": f"There is no tool called {name}. Use one of: {', '.join(TOOLS)}.", "ok": False}
    try:
        args = TOOLS[name].model_validate_json(raw_args or "{}")
    except ValidationError as error:
        return {"text": f"Wrong arguments: {str(error)[:300]}", "ok": False}

    if name == "run_sql":
        return _run_sql(user, args)
    if name == "search_gst":
        return _search_gst(user, args)
    return {
        "text": "Prepared. The app now shows it to the user. Nothing is saved yet: the user must approve it.",
        "proposal": {"tool": EXPRESS_NAME[name], "args": args.model_dump()},
        "ok": True,
    }


def _run_sql(user: User, args: RunSql) -> dict:
    try:
        safe_sql = guard_sql(args.sql)
        with read_shop(user.shop_id) as db:
            cursor = db.execute(safe_sql)
            columns = [_column(c) for c in cursor.description]
            rows = [{k: _plain(v) for k, v in row.items()} for row in cursor.fetchall()]
    except SqlRefused as error:
        return {"text": f"Refused: {error}", "ok": False}
    except psycopg.Error as error:
        return {"text": f"Postgres says: {str(error).splitlines()[0][:300]}", "ok": False}

    seen = rows[:30]
    text = json.dumps({"row_count": len(rows), "rows": seen}, ensure_ascii=False, default=str)
    card = {"type": "table", "title": args.title, "text": _headline(args.title, columns, rows), "columns": columns, "rows": rows, "sql": args.sql}
    return {"text": text, "card": card, "ok": True}


def _search_gst(user: User, args: SearchGst) -> dict:
    entries = search_gst(user.shop_id, args.goods)
    if not entries:
        return {"text": "The GST list is not loaded.", "ok": False}
    lines = [f"[GST:{e['id']}] {e['percent']:g}% | HSN {e['hsn']} | {e['content'][:400]}" for e in entries]
    return {"text": "\n".join(lines), "gst": {e["id"]: e for e in entries}, "ok": True}


# ---- Small helpers that give the table card the same shape as the v1 engine ----

DATE, NUMBERS = 1082, {20, 21, 23, 700, 701, 1700}  # Postgres's own numbers for its types


def _column(column) -> dict:
    kind = "text"
    if column.type_code == DATE:
        kind = "date"
    elif column.type_code in NUMBERS:
        kind = "rupees" if column.name.endswith("_rupees") else "number"
    return {"name": column.name, "label": column.name.removesuffix("_rupees").replace("_", " ").capitalize(), "kind": kind}


def _plain(value):
    if isinstance(value, Decimal):
        return float(value)
    return value.isoformat() if isinstance(value, date) else value


def _headline(title: str, columns: list[dict], rows: list[dict]) -> str:
    if not rows:
        return f"{title}: no record found."
    if len(rows) > 1:
        return title
    cells = [(c, rows[0][c["name"]]) for c in columns]
    if len(cells) == 1:
        return f"{title}: {show(cells[0][1], cells[0][0]['kind'])}"
    return f"{title}: " + ", ".join(f"{c['label']} {show(v, c['kind'])}" for c, v in cells)


def show(value, kind: str) -> str:
    if value is None:
        return "-"
    if kind == "rupees":
        return "₹" + indian_commas(value, 0 if float(value).is_integer() else 2)
    if kind == "number":
        return indian_commas(value, 0 if float(value).is_integer() else 2)
    return str(value)


def indian_commas(value, decimals: int) -> str:
    """1234567 -> 12,34,567 (after the first 3 digits, commas come every 2 digits)"""
    whole, _, part = f"{abs(float(value)):.{decimals}f}".partition(".")
    head, tail = whole[:-3], whole[-3:]
    groups = []
    while head:
        groups.insert(0, head[-2:])
        head = head[:-2]
    return ("-" if float(value) < 0 else "") + ",".join([*groups, tail]) + (f".{part}" if part else "")

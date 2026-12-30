"""Checks SQL written by the AI before it runs. The Python version of sqlGuard.js.

Both guards must agree with evals/sql-guard.json. That file is the test for both.
"""
import sqlglot
from sqlglot import exp

VIEWS = {"sales", "sale_items", "udhaar", "payments", "items"}
MAX_ROWS = 100

# Functions sqlglot knows by name become their own class. We allow only these...
KNOWN = {
    "Sum", "Count", "Avg", "Min", "Max", "Round", "Abs", "Ceil", "Floor", "Coalesce", "Nullif", "Greatest", "Least",
    "Lower", "Upper", "Trim", "Length", "Concat", "GroupConcat", "StringAgg", "ToChar", "TimeToStr", "Case", "If", "Cast", "TryCast",
    "TimestampTrunc", "DateTrunc", "Extract", "MakeInterval", "CurrentDate", "CurrentTimestamp", "ExplodingGenerateSeries",
    "GenerateSeries", "RowNumber", "Rank", "DenseRank", "Lag", "Lead", "FirstValue", "LastValue", "And", "Or", "Exists",
}
# ...and these by their text name.
BY_NAME = {"to_char", "make_interval", "age", "btrim", "date_part"}

NOT_READING = (
    exp.Insert, exp.Update, exp.Delete, exp.Drop, exp.Create, exp.Alter, exp.Merge, exp.Copy, exp.Set,
    exp.Command, exp.Into, exp.Lock,
)


class SqlRefused(Exception):
    pass


def guard_sql(sql: str) -> str:
    try:
        statements = [s for s in sqlglot.parse(sql, read="postgres") if s is not None]
    except sqlglot.errors.SqlglotError as error:
        raise SqlRefused(f"This is not correct SQL: {str(error)[:200]}") from error
    if len(statements) != 1:
        raise SqlRefused("Write exactly one SELECT.")
    tree = statements[0]
    if not isinstance(tree, exp.Query):
        raise SqlRefused("Only SELECT is allowed.")

    own_names = {cte.alias for cte in tree.find_all(exp.CTE)}  # WITH best AS (...)

    for node in tree.walk():
        if isinstance(node, NOT_READING):
            raise SqlRefused("Only reading is allowed.")
        if isinstance(node, (exp.Parameter, exp.Placeholder)):
            raise SqlRefused("Write the values directly, not $1.")
        if isinstance(node, exp.Table) and isinstance(node.this, exp.Identifier):
            ours = node.db in ("", "ask") and not node.catalog
            known = node.name in VIEWS or (node.db == "" and node.name in own_names)
            if not (ours and known):
                raise SqlRefused(f'"{node.name}" can\'t be used. Use only: {", ".join(sorted(VIEWS))}.')
        if isinstance(node, exp.Anonymous):
            if node.name.lower() not in BY_NAME:
                raise SqlRefused(f"The function {node.name} is not allowed.")
        elif isinstance(node, exp.Func) and type(node).__name__ not in KNOWN:
            raise SqlRefused(f"The function {node.sql_name().lower()} is not allowed.")

    # Run the SQL that sqlglot writes back from the CHECKED tree, not the original text.
    # So the thing we checked is exactly the thing that runs.
    return f"SELECT * FROM ({tree.sql(dialect='postgres', comments=False)}) AS answer LIMIT {MAX_ROWS}"

import json
from pathlib import Path

import pytest

from app.sql_guard import SqlRefused, guard_sql

CASES = json.loads((Path(__file__).parents[3] / "evals/sql-guard.json").read_text())


@pytest.mark.parametrize("sql,why", CASES["refuse"], ids=[why for _, why in CASES["refuse"]])
def test_refuses(sql, why):
    with pytest.raises(SqlRefused):
        guard_sql(sql)


@pytest.mark.parametrize("sql", CASES["allow"])
def test_allows(sql):
    assert guard_sql(sql).endswith("LIMIT 100")

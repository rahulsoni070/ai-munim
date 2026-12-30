"""Reading one shop's data. This service has no function that writes: it can't save anything."""
from contextlib import contextmanager
from functools import lru_cache

from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

from .settings import get_settings


@lru_cache
def pool() -> ConnectionPool:
    settings = get_settings()
    return ConnectionPool(
        settings.database_url_pooled or settings.database_url,
        min_size=0,
        max_size=5,
        open=True,
        # prepare_threshold=None: Neon's pooled address does not keep prepared statements
        kwargs={"row_factory": dict_row, "prepare_threshold": None},
    )


@contextmanager
def read_shop(shop_id: str, timeout_ms: int = 5000):
    """One read-only transaction for ONE shop. The same three locks as withShop() in Express."""
    with pool().connection() as db, db.transaction():
        db.execute("SET TRANSACTION READ ONLY")
        db.execute("SET LOCAL ROLE munim_reader")
        db.execute(
            """SELECT set_config('app.shop_id', %s, true),
                      set_config('statement_timeout', %s, true),
                      set_config('TimeZone', 'Asia/Kolkata', true),
                      set_config('search_path', 'ask, public', true)""",
            (shop_id, str(timeout_ms)),
        )
        yield db

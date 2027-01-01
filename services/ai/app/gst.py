"""Find entries in the official GST list. Hybrid search: meaning (vector) + exact words (keyword)."""
import re

from .db import read_shop
from .embeddings import embed_many, model_name


def search_gst(shop_id: str, goods: str, limit: int = 8) -> list[dict]:
    words = [w[:-1] if len(w) > 3 and w.endswith("s") else w for w in re.findall(r"[a-z]{3,}", goods.lower())]
    vector = str(embed_many([goods])[0])
    with read_shop(shop_id) as db:
        return db.execute(
            r"""SELECT id, source, source_url, page, hsn, content, percent
                  FROM (SELECT id, source, source_url, page, hsn, content, gst_percent::float8 AS percent,
                               1 - (embedding <=> %(vector)s::vector) AS meaning,
                               coalesce((SELECT avg((content ~* ('\m' || word))::int) FROM unnest(%(words)s::text[]) AS word), 0) AS word_share
                          FROM gst_chunks
                         WHERE embed_model = %(model)s) AS scored
                 ORDER BY meaning + word_share DESC, id
                 LIMIT %(limit)s""",
            {"vector": vector, "words": words, "model": model_name(), "limit": limit},
        ).fetchall()


def to_card(entries: list[dict]) -> dict:
    """The same shape as the GST card of the v1 engine."""
    return {
        "type": "gst",
        "text": "From the official GST list",
        "entries": [
            {
                "gstPercent": e["percent"],
                "description": (f"HSN {e['hsn']}: " if e["hsn"] else "") + e["content"],
                "source": {"title": e["source"], "page": e["page"], "url": f"{e['source_url']}#page={e['page']}"},
            }
            for e in entries
        ],
    }

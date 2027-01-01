"""Test setup: a fresh database with two small shops, and a pretend AI model."""
import json
import os
import re
import threading
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import psycopg
import pytest

ADMIN_URL = os.environ.get("TEST_DATABASE_URL", "postgresql://postgres@localhost:5432/postgres")
DB_NAME = f"munim_ai_test_{uuid.uuid4().hex[:8]}"
MIGRATIONS = Path(__file__).parents[3] / "db/migrations"

# Settings are read once, so set them before the app is imported.
os.environ.update(
    DATABASE_URL=re.sub(r"/[^/?]*($|\?)", rf"/{DB_NAME}\1", ADMIN_URL),
    DATABASE_URL_POOLED="",
    AI_SERVICE_SECRET="test-secret-test-secret-test-secret!",
    LLM_API_KEY="fake", LLM_MODEL="fake-model", LLM_REASONING_EFFORT="", LLM_FALLBACK_MODEL="",
    EMBED_MODEL="", LANGFUSE_PUBLIC_KEY="", LANGFUSE_SECRET_KEY="",
)


class FakeModel:
    """Speaks the same HTTP language as Gemini, but answers what the test tells it to."""

    def __init__(self):
        self.answers, self.requests = [], []
        fake = self

        class Handler(BaseHTTPRequestHandler):
            def do_POST(self):
                fake.requests.append(json.loads(self.rfile.read(int(self.headers["content-length"]))))
                message = fake.answers.pop(0) if fake.answers else None
                body = {"error": {"message": "down"}} if message is None else {
                    "id": "x", "object": "chat.completion", "created": 0, "model": "fake-model",
                    "choices": [{"index": 0, "finish_reason": "stop", "message": {"role": "assistant", **message}}],
                    "usage": {"prompt_tokens": 50, "completion_tokens": 10, "total_tokens": 60},
                }
                data = json.dumps(body).encode()
                self.send_response(400 if message is None else 200)
                self.send_header("content-type", "application/json")
                self.send_header("content-length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)

            def log_message(self, *_):
                pass

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.url = f"http://127.0.0.1:{self.server.server_port}/v1/"

    def will(self, *messages):
        self.requests.clear()
        self.answers[:] = messages


def says(text):
    return {"content": text}


def calls(tool, **args):
    return {
        "content": None,
        "tool_calls": [{
            "id": f"call_{uuid.uuid4().hex[:6]}", "type": "function",
            "function": {"name": tool, "arguments": json.dumps(args)},
            "extra_content": {"google": {"thought_signature": "keep-me"}},  # Gemini does this
        }],
    }


_model = FakeModel()
os.environ["LLM_BASE_URL"] = _model.url


@pytest.fixture
def model():
    return _model


@pytest.fixture(scope="session")
def shops():
    """Ramesh sold 2 Maggi and Mohan owes him ₹200. Suresh has a secret."""
    with psycopg.connect(ADMIN_URL, autocommit=True) as admin:
        admin.execute(f"CREATE DATABASE {DB_NAME}")
    ids = {}
    with psycopg.connect(os.environ["DATABASE_URL"]) as db:
        for file in sorted(MIGRATIONS.glob("*.sql")):
            db.execute(file.read_text().split("-- migrate:down")[0])
        for owner, item, paise, debtor in (("ramesh", "Maggi", 2800, "Mohan"), ("suresh", "Secret item", 99900, "Hidden person")):
            shop = db.execute("INSERT INTO shops (name) VALUES (%s) RETURNING id", (owner,)).fetchone()[0]
            person = db.execute("INSERT INTO customers (shop_id, name) VALUES (%s, %s) RETURNING id", (shop, debtor)).fetchone()[0]
            sale = db.execute(
                "INSERT INTO sales (shop_id, payment_mode, total_paise, request_id) VALUES (%s, 'cash', %s, gen_random_uuid()) RETURNING id",
                (shop, paise)).fetchone()[0]
            db.execute("INSERT INTO sale_items (shop_id, sale_id, name, qty, line_total_paise) VALUES (%s, %s, %s, 2, %s)", (shop, sale, item, paise))
            db.execute("INSERT INTO ledger_entries (shop_id, customer_id, kind, amount_paise) VALUES (%s, %s, 'udhaar', 20000)", (shop, person))
            ids[owner] = str(shop)
        from app.embeddings import embed_local
        for percent, text in ((5, "Pastry, cakes, biscuits and other bakers' wares"), (18, "Electric fans")):
            db.execute(
                """INSERT INTO gst_chunks (source, source_url, page, entry_no, hsn, content, gst_percent, embed_model, embedding)
                   VALUES ('Test list', 'https://example.com/list.pdf', 81, '1', '1905', %s, %s, 'local-spelling-v1', %s)""",
                (text, percent, str(embed_local(text))))
    yield ids
    from app.db import pool
    pool().close()
    with psycopg.connect(ADMIN_URL, autocommit=True) as admin:
        admin.execute(f"DROP DATABASE {DB_NAME} WITH (FORCE)")

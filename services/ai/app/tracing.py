"""Langfuse tracing: a recording of every step, so we can see WHY the agent gave an answer.

    trace "chat"
      ├─ generation "think"      model, tokens, time
      ├─ tool "run_sql"          the SQL and the rows
      ├─ generation "think"
      └─ guardrail "check"       was every number real?

Without Langfuse keys, step() does nothing, and the rest of the code does not notice.
"""
from contextlib import contextmanager
from functools import lru_cache

from .settings import get_settings


class _Nothing:
    """Stands in for a Langfuse step when tracing is off."""

    def update(self, **_):
        pass


@lru_cache
def _client():
    settings = get_settings()
    if not (settings.langfuse_public_key and settings.langfuse_secret_key):
        return None
    from langfuse import Langfuse

    return Langfuse(
        public_key=settings.langfuse_public_key,
        secret_key=settings.langfuse_secret_key,
        base_url=settings.langfuse_base_url,
    )


@contextmanager
def step(name: str, kind: str = "span", **details):
    client = _client()
    if client is None:
        yield _Nothing()
        return
    with client.start_as_current_observation(name=name, as_type=kind, **details) as observation:
        yield observation


def send_now():
    """Cloud Run may pause us right after the answer, so send the recording before that."""
    client = _client()
    if client is not None:
        client.flush()

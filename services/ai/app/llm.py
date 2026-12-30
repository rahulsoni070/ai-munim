"""The only file that calls an AI model. Same idea as apps/api/src/ai/llm.js."""
import json
import logging
import re
import time
from dataclasses import dataclass, field
from functools import lru_cache

from openai import OpenAI, OpenAIError
from pydantic import BaseModel, ValidationError

from .settings import get_settings
from .tracing import step

log = logging.getLogger("munim.llm")


class ModelDown(Exception):
    """No model answered. Express then uses the simpler v1 engine."""


@dataclass
class Usage:
    """Adds up the cost of one request, which can hold several model calls."""

    calls: list[dict] = field(default_factory=list)


@lru_cache
def providers() -> list[tuple[OpenAI, str]]:
    s = get_settings()
    result = [(OpenAI(api_key=s.llm_api_key, base_url=s.llm_base_url, timeout=30, max_retries=1), s.llm_model)]
    if s.llm_fallback_model:
        backup = OpenAI(
            api_key=s.llm_fallback_api_key or s.llm_api_key,
            base_url=s.llm_fallback_base_url or s.llm_base_url,
            timeout=30,
            max_retries=1,
        )
        result.append((backup, s.llm_fallback_model))
    return result


def ask(messages: list[dict], usage: Usage, name: str, **options):
    """Send the conversation to the first model that works, and return its message."""
    effort = get_settings().llm_reasoning_effort
    if effort:
        options["reasoning_effort"] = effort

    for client, model in providers():
        started = time.perf_counter()
        with step(name, "generation", model=model, input=messages) as trace:
            try:
                reply = client.chat.completions.create(model=model, messages=messages, max_tokens=4000, **options)
                if not reply.choices:
                    raise ModelDown("empty answer")
            except (OpenAIError, ModelDown) as error:
                log.warning("%s failed: %s", model, str(error)[:200])
                usage.calls.append({"model": model, "ms": _ms(started), "ok": False})
                trace.update(level="ERROR", status_message=str(error)[:200])
                continue
            tokens_in = reply.usage.prompt_tokens if reply.usage else None
            tokens_out = reply.usage.completion_tokens if reply.usage else None
            usage.calls.append({"model": model, "input": tokens_in, "output": tokens_out, "ms": _ms(started), "ok": True})
            message = reply.choices[0].message
            trace.update(
                output=message.model_dump(exclude_none=True),
                usage_details={"input": tokens_in or 0, "output": tokens_out or 0},
            )
            return message
    raise ModelDown("Every model failed.")


def ask_json[T: BaseModel](messages: list[dict], shape: type[T], usage: Usage, name: str) -> T:
    """Ask for JSON of a given shape. If it is wrong, say what was wrong and try once more."""
    messages = list(messages)
    for _ in range(2):
        message = ask(messages, usage, name, response_format={"type": "json_object"})
        text = re.sub(r"^```(?:json)?\s*|\s*```$", "", (message.content or "").strip())
        try:
            return shape.model_validate(json.loads(text))
        except (ValidationError, json.JSONDecodeError) as error:
            messages += [
                {"role": "assistant", "content": text},
                {"role": "user", "content": f"That was not valid. Problem: {str(error)[:300]}. Reply again with only the correct JSON."},
            ]
    raise ModelDown("The model did not send valid JSON.")


def _ms(started: float) -> int:
    return round((time.perf_counter() - started) * 1000)

"""Turn text into 768 numbers ("a vector"). Texts with a similar meaning get similar numbers.

Two ways:
  api    a real embedding model. It knows that "sabun" and "soap" are close.
  local  no key needed. It only compares spelling: shared words and 3-letter pieces.

The local way is written twice, here and in apps/api/src/ai/embeddings.js, and both must give
the SAME numbers. A test checks that with evals/embedding-check.json.
"""
import math
import os
import re
import unicodedata

SIZE = 768
LOCAL_NAME = "local-spelling-v1"


def model_name() -> str:
    return os.environ.get("EMBED_MODEL") or LOCAL_NAME


def _hash(text: str) -> int:
    """FNV-1a: a tiny, fast way to turn text into a number. The same text always gives the same number."""
    value = 0x811C9DC5
    for byte in text.encode():
        value = ((value ^ byte) * 0x01000193) & 0xFFFFFFFF
    return value


def embed_local(text: str) -> list[float]:
    clean = unicodedata.normalize("NFKC", text.lower())
    vector = [0.0] * SIZE
    for word in re.findall(r"[a-z]{3,}", clean):
        if len(word) > 3 and word.endswith("s"):
            word = word[:-1]  # biscuits -> biscuit
        vector[_hash(word) % SIZE] += 3.0
        for i in range(len(word) - 2):
            vector[_hash("#" + word[i : i + 3]) % SIZE] += 1.0
    length = math.sqrt(sum(v * v for v in vector)) or 1.0
    return [v / length for v in vector]


def embed_many(texts: list[str]) -> list[list[float]]:
    if model_name() == LOCAL_NAME:
        return [embed_local(t) for t in texts]

    from openai import OpenAI

    client = OpenAI(
        api_key=os.environ["LLM_API_KEY"],
        base_url=os.environ.get("LLM_BASE_URL") or "https://generativelanguage.googleapis.com/v1beta/openai/",
        max_retries=6,  # waits longer each time when the free limit is reached
    )
    reply = client.embeddings.create(model=model_name(), input=texts, dimensions=SIZE)
    return [row.embedding for row in sorted(reply.data, key=lambda r: r.index)]

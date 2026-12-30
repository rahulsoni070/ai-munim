"""Read the GST notifications and fill the gst_chunks table.

    pip install -r db/gst/requirements.txt
    python db/gst/ingest.py            # reads settings from .env

The steps of every RAG system:
    PDF -> text -> CHUNKS -> EMBEDDINGS -> database

Our chunk is ONE ENTRY of the list ("123. 1905 Pastry, cakes, biscuits...").
Cutting every 500 letters would mix two goods with two different rates in one chunk.
"""
import os
import re
import sys
from pathlib import Path

import psycopg
from pypdf import PdfReader

from embeddings import embed_many, model_name

HERE = Path(__file__).parent
RATES = {
    "file": HERE / "notification-9-2025-rates.pdf",
    "source": "Notification 9/2025-Central Tax (Rate), 17 Sep 2025",
    "url": "https://egazette.gov.in/WriteReadData/2025/266209.pdf",
    "first_page": 76,
}
EXEMPT = {
    "file": HERE / "notification-10-2025-exempt.pdf",
    "source": "Notification 10/2025-Central Tax (Rate), 17 Sep 2025",
    "url": "https://egazette.gov.in/WriteReadData/2025/266210.pdf",
    "first_page": 16,
}

# The list gives CENTRAL tax only. The state adds the same again, so GST = 2 x this number.
SCHEDULES = {"I": 2.5, "II": 9, "III": 20, "IV": 1.5, "V": 0.125, "VI": 0.75}

# These changed after September 2025. No answer is better than an old rate. See README.md.
CHANGED_LATER = re.compile(r"tobacco|pan masala|\bbiris?\b|gutkha|nicotine", re.I)
CHANGED_ENTRIES = {("I", "237")}

ENTRY = re.compile(r"^(\d{1,3}[A-Z]?)\.(?:\s+(.*))?$")
SCHEDULE = re.compile(r"^Schedule\s+([IVX]+)\s*[–-]")
PAGE_HEADER = re.compile(r"GAZETTE OF INDIA|^\[.*3\(i\)\]|^\(1\)|^S\. ?No|^Sub-heading|^heading/Tariff|^item$|^Description of", re.I)
# "1905 40 00 Rusks..." -> code "1905 40 00", then the goods
HSN = re.compile(r"^((?:\[?(?:\d{2,8}|or|and|to|except|other than|Any Chapter|Chapter)[\s,;/\]]*)+)(.*)$", re.S)


def load_env():
    """Read .env by hand, so there is one package less to install."""
    env_file = HERE.parents[1] / ".env"
    if env_file.exists():
        for line in env_file.read_text().splitlines():
            key, sep, value = line.partition("=")
            if sep and not key.startswith("#"):
                os.environ.setdefault(key.strip(), value.strip().strip('"'))


def lines_of(document):
    """Every line of the PDF, with its printed page number."""
    for index, page in enumerate(PdfReader(document["file"]).pages):
        for line in page.extract_text().splitlines():
            line = " ".join(line.split())
            if line and not PAGE_HEADER.search(line):
                yield document["first_page"] + index, line


def read_entries(document, schedule=None):
    """Join the lines of each numbered entry. A new entry must have the NEXT number (the PDF
    skips a few), so a sub-list inside a description (1., 2., 3.) is not taken for a new entry."""
    current, expected = None, 1
    for page, line in lines_of(document):
        heading = SCHEDULE.match(line)
        if heading:
            if current:
                yield current
            schedule, current, expected = heading[1], None, 1
            continue
        if line.startswith(("Explanation", "Annexure")) or line == "SCHEDULE":
            if current:
                yield current
            current = None
            if line == "SCHEDULE":
                schedule, expected = "exempt", 1
            elif schedule == "exempt":
                return  # the exempt list is over
            continue
        entry = ENTRY.match(line)
        number = int(re.match(r"\d+", entry[1])[0]) if entry else 0
        if schedule and expected <= number <= expected + 3:
            if current:
                yield current
            current = {"schedule": schedule, "entry_no": entry[1], "page": page, "text": entry[2] or ""}
            expected = number + 1
        elif current:
            current["text"] += "\n" + line
    if current:
        yield current


def to_chunk(entry, document):
    text = entry["text"].strip()
    match = HSN.match(text)
    hsn, content = (match[1], match[2]) if match else ("", text)
    content = " ".join(content.split())
    percent = 0 if entry["schedule"] == "exempt" else SCHEDULES[entry["schedule"]] * 2
    return {
        "source": document["source"], "source_url": document["url"], "page": entry["page"],
        "entry_no": entry["entry_no"], "hsn": " ".join(hsn.split()).strip(" ,"),
        "content": content, "gst_percent": percent,
    }


def read_all_chunks():
    chunks = []
    for document in (RATES, EXEMPT):
        for entry in read_entries(document):
            too_old = CHANGED_LATER.search(entry["text"]) or (entry["schedule"], entry["entry_no"]) in CHANGED_ENTRIES
            if entry["schedule"] == "VII" or too_old:
                continue
            chunk = to_chunk(entry, document)
            if len(chunk["content"]) >= 3:
                chunks.append(chunk)
    return chunks


def main():
    load_env()
    chunks = read_all_chunks()
    print(f"Read {len(chunks)} entries. Making vectors with: {model_name()}")

    vectors = []
    for start in range(0, len(chunks), 100):
        vectors += embed_many([c["content"] for c in chunks[start : start + 100]])
        print(f"  {len(vectors)} of {len(chunks)}", file=sys.stderr)

    with psycopg.connect(os.environ["DATABASE_URL"]) as db:
        db.execute("DELETE FROM gst_chunks")  # start fresh, so running twice never makes doubles
        with db.cursor() as cur:
            cur.executemany(
                """INSERT INTO gst_chunks (source, source_url, page, entry_no, hsn, content, gst_percent, embed_model, embedding)
                   VALUES (%(source)s, %(source_url)s, %(page)s, %(entry_no)s, %(hsn)s, %(content)s, %(gst_percent)s, %(model)s, %(vector)s)""",
                [{**c, "model": model_name(), "vector": str(v)} for c, v in zip(chunks, vectors)],
            )
    print(f"Saved {len(chunks)} entries.")


if __name__ == "__main__":
    main()

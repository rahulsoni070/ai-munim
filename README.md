# AI Munim

A register for small Indian shops that you fill by typing the way you speak.

> "2 maggi 28, ek parle g 10, Ramesh udhaar"  →  a checked bill, saved in one tap

## Who it is for

Small kirana shop owners who write sales and udhaar in a paper register, or keep them in their head.
Recording is slow at a busy counter, udhaar gets forgotten, and simple questions like
"who owes me money?" have no quick answer. More in [docs/problem.md](docs/problem.md).

## What it does

1. **Quick sale:** type a sale in Hinglish, check the bill, save it.
2. **Udhaar register:** who owes how much, payments, and a WhatsApp reminder link.
3. **Ask Munim:** "is hafte sabse zyada kya bika?" gets an exact answer from the shop's own data.
4. **GST rates:** answers come from the official notification, with the page number.
5. **Approve first:** the AI can prepare a bill, a payment or a stock change. Nothing is saved until the owner taps Approve.

## How it works

```
 Phone / laptop (React)
        │  login token
        ▼
 Express API ── checks login, role and speed limit
        │
        ├─► AI model        reads the words, picks a tool, writes a SELECT
        │                   (never does maths, never saves)
        ▼
 Our code ── checks names, prices, SQL and permissions
        ▼
 Postgres ── exact totals, one locked room per shop (Row Level Security)
```

**One idea runs through the whole app: the AI understands, the database counts, the owner decides.**

## Run it on your laptop

You need Node 22, Python 3.11+, and a Postgres database with pgvector (a free Neon project works).

```bash
npm install
cp .env.example .env          # then fill DATABASE_URL and JWT_SECRET
npx dbmate up                 # makes the tables
pip install -r db/seeds/requirements.txt -r db/gst/requirements.txt
python db/seeds/seed.py       # a demo shop with 90 days of made-up sales
python db/gst/ingest.py       # loads the GST list
npm run dev:api               # terminal 1
npm run dev:web               # terminal 2, then open http://localhost:5173
```

Without `LLM_API_KEY` the app runs on simple rules instead of AI, and says so on the screen.
In that case also leave `EMBED_MODEL` empty.

## Tests and evals

```bash
npm test             # needs a local Postgres: set TEST_DATABASE_URL
npm run eval:sales   # reads 30 test lines and saves the score in evals/results
```

| 30-line sale test | Lines fully correct |
| --- | --- |
| Simple rules, no AI (31 Dec 2026) | 19 of 30 (63%) |
| With an AI model | not run yet |

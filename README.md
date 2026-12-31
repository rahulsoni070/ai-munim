# AI Munim

A register for small Indian shops that you fill by typing the way you speak.

> "2 maggi 28, ek parle g 10, Ramesh udhaar"  →  a checked bill, saved in one tap

## Who it is for

Small kirana shop owners who write sales and udhaar in a paper register, or keep them in their head.
Recording is slow at a busy counter, udhaar gets forgotten, and simple questions like
"who owes me money?" have no quick answer. More in [docs/problem.md](docs/problem.md).

## What it does

1. **Quick sale:** speak or type a sale in Hindi, Hinglish or English, check the bill, save it.
2. **Udhaar register:** who owes how much, payments, and a WhatsApp reminder link.
3. **Ask Munim:** "is hafte sabse zyada kya bika?" gets an exact answer from the shop's own data.
4. **GST rates:** answers come from the official notification, with the page number.
5. **Approve first:** the AI can prepare a bill, a payment or a stock change. Nothing is saved until the owner taps Approve.

**Voice:** the mic only fills the text box. The owner reads the words and taps the button, exactly as with typing.
Answers can also be read aloud. It uses the browser's own speech features, so it works in Chrome and Safari and needs no key.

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

The AI part comes in two versions:

- **v1, inside Express:** the AI makes one plan of up to 5 steps, and our code runs it.
- **v2, `services/ai`:** a Python agent (FastAPI + LangGraph) that works in a loop: think, use a tool, check.
  A checker written in plain code sends the answer back if a number is not in any tool result.
  It can only read and propose. If it is down, Express uses v1.

```
 React ──► Express ──► Python agent:  think ──► tool ──► think ──► check
              │  ▲                                                   │
              │  └────────── answer, tables, proposals ◄─────────────┘
              ▼
           Postgres        (saved only after the owner taps Approve)
```

**One idea runs through the whole app: the AI understands, the database counts, the owner decides.**

## Run it on your laptop

You need Node 22, Python 3.12+, and a Postgres database with pgvector (a free Neon project works).

```bash
npm install
cp .env.example .env          # then fill DATABASE_URL and JWT_SECRET
npx dbmate up                 # makes the tables

python3 -m venv .venv && source .venv/bin/activate
pip install -r db/seeds/requirements.txt -r db/gst/requirements.txt
python db/seeds/seed.py       # a demo shop with 90 days of made-up sales
python db/gst/ingest.py       # loads the GST list

npm run dev:api               # terminal 1
npm run dev:web               # terminal 2, then open http://localhost:5173
```

Without `LLM_API_KEY` the app runs on simple rules instead of AI, and says so on the screen.
In that case also leave `EMBED_MODEL` empty.

**More steps** (Python agent, Langfuse, Render, Google Cloud Run): [docs/setup-and-deploy.md](docs/setup-and-deploy.md)

## Tests and evals

```bash
npm test                              # API. Needs a local Postgres with pgvector: set TEST_DATABASE_URL
npm run eval:sales                    # 30 typed sales, saves the score in evals/results

cd services/ai
pip install -r requirements-dev.txt
python -m pytest                      # agent and SQL guard. Also needs TEST_DATABASE_URL
python evals_agent.py                 # 20 questions, needs an AI key
```

The tests use a pretend AI that answers what the test tells it. So they check our code, not how smart a model is.
The evals measure the model.

| Eval | Engine | Score |
| --- | --- | --- |
| 30 typed sales | simple rules, no AI (31 Dec 2026) | 23 of 30 (77%) |
| 30 typed sales | a real AI model | not run yet |
| 20 agent questions | a real AI model | not run yet |

## Limits

- No real shop has used it yet. The demo shop is made-up data.
- Free AI plans may use prompts to improve their products. Use a paid key for a real shop.
- In v2, names and amounts from the results go to the AI model. Phone numbers never do.
- The checker proves that a number is real, not that it answers the right question. That is why the table is always shown.
- GST: tobacco and pan masala are left out, because their rates changed after our two documents.
- Voice depends on the browser: Chrome and Safari yes, Firefox no. Chrome normally sends the sound to Google to turn it into words.
  This app never receives or stores the sound. Voice has been tested with a pretend microphone, not yet with many real voices.
- Speed limits are counted in one server's memory. It needs internet.

## Docs

- [The code, file by file, in simple English](docs/guide.md)
- [Setup and deploy, step by step](docs/setup-and-deploy.md)
- [Manual test](docs/manual-test.md)
- [Demo script and pitch](docs/demo-script.md)

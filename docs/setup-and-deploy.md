# Your steps, in order

These steps need your accounts and your keys, so only you can do them.
Never put a key in the code, in a chat, or in GitHub. Keys live only in `.env` and in your host's settings.

For IRYS you need **steps 1 to 5, and 8 to 10**. Steps 6 and 7 (Python agent, Google Cloud) can come later:
the app is complete without them.

## 1. Get the code

```bash
git fetch
git switch phase-2-python-agent     # it has Phase 1 and Phase 2
npm install
cp .env.example .env                # if you already have a .env, copy the new lines into it
```

## 2. Database (Neon)

1. In Neon, copy two addresses: one **with** `-pooler`, one **without**.
2. Put them in `.env` as `DATABASE_URL_POOLED` (with) and `DATABASE_URL` (without).
3. Make a secret and put it in `JWT_SECRET`:
   ```bash
   node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
   ```
4. Make the tables: `npx dbmate up`

## 3. AI key

1. Make a free key: https://aistudio.google.com/apikey
2. Put it in `.env` as `LLM_API_KEY`. The other `LLM_` lines are already filled.
3. No key yet? Leave it empty, and make `EMBED_MODEL=""` empty too. The app runs on simple rules.

The free plan has small limits per minute and may use your prompts to improve Google's products.
That is fine for made-up demo data. It is not fine for a real shop.

## 4. Load the demo data and start

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r db/seeds/requirements.txt -r db/gst/requirements.txt
python db/seeds/seed.py       # demo shop. Run it again on the day of the demo
python db/gst/ingest.py       # GST list. Run it again if you change EMBED_MODEL
```

Then two terminals: `npm run dev:api` and `npm run dev:web`. Open http://localhost:5173

If the GST script stops with a limit error, wait a few minutes and run it again.

Now do [the manual test](manual-test.md), then `npm run eval:sales`. Put the real score in the README.

## 5. Put it online (Render, the quick way)

1. render.com → New → Web Service → choose this repo and the branch.
2. Language: **Docker**. It finds the `Dockerfile` by itself. Region: Singapore, close to your database.
3. Instance: Free.
4. Environment: add `DATABASE_URL`, `DATABASE_URL_POOLED`, `JWT_SECRET`, `LLM_API_KEY`, `LLM_BASE_URL`,
   `LLM_MODEL`, `LLM_REASONING_EFFORT`, `LLM_FALLBACK_MODEL`, `EMBED_MODEL`, the same as in your `.env`.
   **Not** `PORT`: Render sets that.
5. Deploy. Open `https://your-app.onrender.com/api/health`. You should see `{"ok":true}`.
   The live link is `https`, so the mic works on your phone too.

A free Render app sleeps when nobody uses it, and the first visit is then slow. Open it a few minutes before you show it.

## 6. Turn on the Python agent (v2) on your laptop

1. In `.env`: `AI_SERVICE_URL="http://localhost:8000"`, and any long secret in `AI_SERVICE_SECRET`.
2. A third terminal:
   ```bash
   source .venv/bin/activate
   pip install -r services/ai/requirements.txt
   cd services/ai
   uvicorn app.main:app --reload --port 8000
   ```
3. Restart `npm run dev:api`. On the Ask page you now see "What I did: …" under each answer.
4. Langfuse (optional): make a free project at https://cloud.langfuse.com, put the two keys in `.env`, restart Python.
5. Give the agent marks. It takes about 6 minutes, because it waits between questions for the free limit:
   ```bash
   python evals_agent.py
   ```

If something goes wrong, make `AI_SERVICE_URL=""` empty again. You are back on v1.

## 7. Google Cloud Run (your Phase 2 plan)

Google asks for a **billing account with a card**, even for the free amount. Set a budget alert first.

1. Install the `gcloud` tool, then `gcloud init`.
2. Make two files in the project folder. Git ignores them. Fill them with your values:

   `cloudrun-ai.yaml`
   ```yaml
   DATABASE_URL: "..."
   DATABASE_URL_POOLED: "..."
   AI_SERVICE_SECRET: "..."
   LLM_API_KEY: "..."
   LLM_MODEL: "gemini-helium"
   LLM_REASONING_EFFORT: "low"
   LLM_FALLBACK_MODEL: "gemini-3.5-flash-lite"
   EMBED_MODEL: "gemini-embedding-001"
   LANGFUSE_PUBLIC_KEY: "..."
   LANGFUSE_SECRET_KEY: "..."
   ```
   `cloudrun-web.yaml`: the same, without the Langfuse lines, plus `JWT_SECRET`, and `AI_SERVICE_URL` from step 3.
3. The Python service first:
   ```bash
   gcloud run deploy munim-ai --source services/ai --region asia-southeast1 --allow-unauthenticated --max-instances 1 --env-vars-file cloudrun-ai.yaml
   ```
   Copy the address it prints into `cloudrun-web.yaml` as `AI_SERVICE_URL`.
4. Then the app:
   ```bash
   gcloud run deploy munim-web --source . --region asia-southeast1 --allow-unauthenticated --max-instances 1 --env-vars-file cloudrun-web.yaml
   ```

`--allow-unauthenticated` means the address is open, but the Python service still refuses everybody without
the one-minute pass from Express. `--max-instances 1` keeps the bill small, and our speed limits count right.

## 8. Make the repo public

1. Look at the pull requests, merge Phase 1, then Phase 2.
2. Check that no key is in the code: `git log -p | grep -iE "api_key|secret|password" | less`
3. Choose a licence (MIT is common) if the IRYS form asks for one.
4. GitHub → Settings → General → Change visibility → Public.

## 9. Record the demo

Follow [the demo script](demo-script.md). Run the seed again just before you record.

## 10. Submit on IRYS

Challenge 02 closes on **Jan 1, 2027 at 11:59 PM IST**. Read the form and its terms before you start,
because that page needs your sign-in. Keep ready: repo link, live link, video link, a short description.

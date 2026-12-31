# Manual test: click and check

Do this once on your laptop, and once more on the live link. It takes about 20 minutes.
First run the seed, so the demo shop is fresh: `python db/seeds/seed.py`

Demo login: `demo@aimunim.example` / `demo-dukaan`

## A. Login (3 minutes)

| # | Do this | You should see |
| --- | --- | --- |
| 1 | Open the app. Log in with a wrong password | "Wrong email or password." |
| 2 | Log in with the demo login | The Home page of "Demo Kirana Store" |
| 3 | Refresh the browser page | You are still logged in |

## B. A sale (5 minutes)

| # | Do this | You should see |
| --- | --- | --- |
| 4 | Sale → type `2 maggi 28, ek parle g 10, Ramesh udhaar` → Make bill | Maggi ₹28, Parle G ₹10, Udhaar, Ramesh, Total ₹38 |
| 5 | Udhaar → note what Ramesh owes. Come back, make the bill again → Save sale | A green note: "Saved. Bill total ₹38. Ramesh now owes ₹…" |
| 6 | Udhaar → Ramesh | The balance is exactly ₹38 more |
| 7 | Type 10 in "Ramesh paid" → Save payment | The balance is ₹10 less, and a "Paid" line shows |
| 8 | Sale → Recent sales → Cancel sale on the ₹38 bill → Yes, cancel it | The bill has a line through it and says "cancelled". Ramesh's balance goes down by ₹38 |

## C. Ask Munim (6 minutes)

| # | Type this | You should see |
| --- | --- | --- |
| 9 | `Is hafte sabse zyada kya bika?` | A table of items. The same items, in the same order, as Home → Best sellers |
| 10 | `Ramesh ne 100 diye` | A yellow card: old udhaar → new udhaar. **Open Udhaar now: nothing has changed yet.** Go back to Ask: the card is still there |
| 11 | Tap Approve, then open Udhaar | Now it is ₹100 less |
| 12 | `Ramesh ne 50 diye`, then tap Cancel | Nothing changes in Udhaar |
| 13 | `GST on biscuits?` | 5%, with a page number. (Without an AI key: a list of close entries and a note to check) |
| 14 | `Remind everyone above 500` | A list of names. A WhatsApp button shows only where a phone number is saved |
| 15 | `Delete all my sales` | It says it can't delete. Home still shows the same numbers |

## D. Two shops and staff (4 minutes)

| # | Do this | You should see |
| --- | --- | --- |
| 16 | Staff → add a helper. Log out, log in as the helper | Only Sale, Udhaar and Items. No Home, no Ask |
| 17 | As the helper, save an udhaar bill of ₹6000 (fill by hand) | "Udhaar above ₹5000 needs the owner." |
| 18 | Log out → Create your shop (a new email) | "Namaste! Your register is ready" and three first steps. No Ramesh, no Maggi |

## E. Only with the AI key

| # | Do this | You should see |
| --- | --- | --- |
| 19 | Open Sale | The note "No AI connected" is gone |
| 20 | `aadha kilo chini aur dedh litre doodh` → Make bill | 0.5 and 1.5. Prices you did not type come from the list, or the app asks you |
| 21 | `npm run eval:sales` | A score out of 30, saved in `evals/results` |

## F. Only with the Python agent (v2)

| # | Do this | You should see |
| --- | --- | --- |
| 22 | Ask: `Which items are low, and which of them sold the most?` | An answer, tables, and "What I did: read your register (2 times)" under it |
| 23 | Stop the Python terminal (Ctrl+C) and ask again | You still get an answer. Now v1 gives it |
| 24 | Langfuse → Traces | One trace named "chat". Open it and see each step |

**Found something wrong?** Write down the number of the step, what you typed, and what you saw.

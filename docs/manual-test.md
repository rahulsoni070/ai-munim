# Manual test: click and check

Do this once on your laptop, and once more on the live link. It takes about 25 minutes.
First run the seed, so the demo shop is fresh: `python db/seeds/seed.py`

Demo login: `demo@aimunim.example` / `demo-dukaan`

## A. Login (3 minutes)

| # | Do this | You should see |
| --- | --- | --- |
| 1 | Open the app. Log in with a wrong password | "Wrong email or password." |
| 2 | Tap **Use demo login**, then **Log in** | The Home page of "Demo Kirana Store" |
| 2b | Tap a bar in "Last 7 days", then Previous and Next | The list under it shows that day's items. The total is the same as the bar |
| 3 | Refresh the browser page | You are still logged in |

## B. A sale (5 minutes)

| # | Do this | You should see |
| --- | --- | --- |
| 4 | Sale → type `2 maggi 28, ek parle g 10, Ramesh udhaar` → Make bill | Maggi ₹28, Parle G ₹10, Udhaar, Ramesh, Total ₹38 |
| 5 | Udhaar → note what Ramesh owes. Come back, make the bill again → Save sale | A green note: "Saved. Bill total ₹38. Ramesh now owes ₹…" |
| 6 | Udhaar → Ramesh | The balance is exactly ₹38 more |
| 7 | Type 10 in "Ramesh paid" → Save payment | The balance is ₹10 less, and a "Paid" line shows |
| 7b | Sale → type `2 maggi 28` → Make bill → change Qty to 5 | The amount becomes ₹70, and ₹70 is what gets saved |
| 8 | Sale → Recent sales → Cancel sale on the ₹38 bill. A pop-up asks first → Yes, cancel it | The bill has a line through it and says "cancelled". Ramesh's balance goes down by ₹38 |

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
| 17 | Owner: Sale → Fill by hand → Apple, Qty 5, Price of 1 = 14 | Under the line: 5 × ₹14 = ₹70. Total ₹70, and ₹70 after saving |
| 17b | As the helper, save an udhaar bill of ₹6000 (fill by hand) | "Udhaar above ₹5000 needs the owner." |
| 18 | Log out → Create your shop (a new email) | "Namaste! Your register is ready" and three first steps. No Ramesh, no Maggi |

## V. Voice (5 minutes)

Use **Chrome** on your laptop at `http://localhost:5173`, or the live `https` link on your phone.
On a phone, `http://192.168...` will not work: the browser blocks the mic there.

| # | Do this | You should see |
| --- | --- | --- |
| V1 | Sale → **Speak** → Allow the microphone. Say: "Ramesh ko do Maggi atthais udhaar" | The words appear in the box, like `ramesh ko 2 maggi 28 udhaar` |
| V2 | Wait. Do not tap anything | Nothing else happens. No bill, nothing saved |
| V3 | Fix a wrong word by typing, then tap **Make bill** | Maggi, 2, ₹28, Udhaar, Ramesh. Save it only if you want to |
| V4 | Tap **Speak** again and say "ek Parle G das" | It is added after a comma. The old words stay |
| V5 | Change the language to **English**. Say "two Maggi twenty eight, Ramesh udhaar" | English letters. If "udhaar" is heard wrongly, use Hindi / Hinglish |
| V6 | Ask → **Speak**: "Is hafte sabse zyada kya bika" → tap **Ask** | The table. Tap **Listen**: you hear the top three items in Hindi, with the same numbers |
| V7 | Turn on **Read answers aloud**. Say "Ramesh ne sau rupaye diye" → tap **Ask** | You hear it. The card waits for your Approve |
| V8 | Tap **Speak** and stay silent | "I did not hear anything…" |
| V9 | Block the mic for this site (icon left of the address), then tap **Speak** | "The microphone is blocked…", and typing still works |
| V10 | Open the page in Firefox | "To speak instead of typing, open this page in Chrome or Safari." |

On a Mac or iPhone with Safari, turn on Siri or Dictation first.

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

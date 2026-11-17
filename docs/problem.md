# AI Munim · Problem Statement (PRD-lite)

## Problem
Small kirana shop owners in India record sales and udhaar (credit) in paper
registers or not at all. Recording is slow at a busy counter, udhaar gets
forgotten, and owners can't answer simple questions like "what sold most
this week?" or "who owes me money?".

## Users
- **Owner:** sees everything, asks questions, approves actions
- **Staff:** records sales quickly at the counter

## User stories
1. As an owner, I want to type a sale the way I speak ("2 maggi 28, ek parle g 10")
   so that recording takes seconds, not minutes.
2. As an owner, I want to see who owes me money and how much,
   so that I can collect it on time.
3. As an owner, I want to ask questions in Hinglish ("is hafte kya bika?")
   and get exact answers from my own sales data.
4. As an owner, I want to send a polite WhatsApp reminder to a customer
   who owes money, with one click.
5. As an owner, I want the AI to ask for my approval before it changes
   anything, so that my records stay correct.

## Success metrics (targets)
- Sale-line parsing accuracy: 90% or more on 30 test lines
- A typed sale is saved in under 10 seconds
- 0 rows leaked between shops
- 2 pilot shops use it with real entries

## Out of scope (v1)
- UPI / payment collection
- GST return filing
- Offline mode, native mobile app

## Notes from shop owners
(To fill in after visiting shops)
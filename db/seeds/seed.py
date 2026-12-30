"""Fill the database with ONE demo shop: 12 items, 8 customers, 90 days of sales.

Run (from the project folder):
    pip install -r db/seeds/requirements.txt
    python db/seeds/seed.py

Everything here is made up. Running it again deletes the old demo shop and makes a new one.
It never touches any other shop.
"""
import os
import random
import uuid
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

import bcrypt
import psycopg

DEMO_EMAIL = "demo@aimunim.example"
DEMO_PASSWORD = os.environ.get("DEMO_PASSWORD", "demo-dukaan")
IST = ZoneInfo("Asia/Kolkata")

# name, price in rupees, stock now, how often it sells (bigger = more often)
ITEMS = [
    ("Maggi", 14, 48, 10), ("Parle G", 10, 60, 9), ("Amul Milk", 30, 12, 10), ("Bread", 40, 3, 6),
    ("Tata Salt", 28, 20, 3), ("Chini", 45, 35, 5), ("Atta", 40, 50, 5), ("Fortune Oil", 150, 4, 2),
    ("Surf Excel", 20, 25, 3), ("Good Day", 30, 18, 5), ("Chai Patti", 60, 2, 3), ("Anda", 7, 90, 7),
]
CUSTOMERS = ["Ramesh", "Priya", "Mohan Lal", "Sunita Devi", "Imran", "Kavita", "Deepak", "Farah"]


def database_url() -> str:
    """Use DATABASE_URL from the environment, or read it from the .env file."""
    if os.environ.get("DATABASE_URL"):
        return os.environ["DATABASE_URL"]
    env_file = Path(__file__).resolve().parents[2] / ".env"
    for line in env_file.read_text().splitlines():
        if line.startswith("DATABASE_URL="):
            return line.split("=", 1)[1].strip().strip('"')
    raise SystemExit("DATABASE_URL is not set. Copy .env.example to .env and fill it.")


def delete_old_demo(db):
    row = db.execute(
        "SELECT m.shop_id, u.id FROM users u JOIN memberships m ON m.user_id = u.id WHERE u.email = %s",
        (DEMO_EMAIL,),
    ).fetchone()
    if row:
        shop_id, user_id = row
        # Children first, because the other tables point at sales, customers and products.
        for table in ("ledger_entries", "sale_items", "sales", "customers", "products"):
            db.execute(f"DELETE FROM {table} WHERE shop_id = %s", (shop_id,))
        db.execute("DELETE FROM shops WHERE id = %s", (shop_id,))
        db.execute("DELETE FROM users WHERE id = %s", (user_id,))


def make_shop(db):
    password_hash = bcrypt.hashpw(DEMO_PASSWORD.encode(), bcrypt.gensalt(12)).decode()
    user_id = db.execute(
        "INSERT INTO users (name, email, password_hash) VALUES ('Demo Owner', %s, %s) RETURNING id",
        (DEMO_EMAIL, password_hash),
    ).fetchone()[0]
    shop_id = db.execute("INSERT INTO shops (name, city) VALUES ('Demo Kirana Store', 'Jaipur') RETURNING id").fetchone()[0]
    db.execute("INSERT INTO memberships (user_id, shop_id, role) VALUES (%s, %s, 'owner')", (user_id, shop_id))
    return user_id, shop_id


def main():
    random.seed(7)  # the same "random" numbers every time, so the demo never changes
    now = datetime.now(IST)

    with psycopg.connect(database_url()) as db:  # one transaction: all of it, or nothing
        delete_old_demo(db)
        user_id, shop_id = make_shop(db)

        products = {}
        for name, price, stock, _ in ITEMS:
            products[name] = db.execute(
                "INSERT INTO products (shop_id, name, price_paise, stock_qty, low_stock_at) VALUES (%s, %s, %s, %s, 5) RETURNING id",
                (shop_id, name, price * 100, stock),
            ).fetchone()[0]
        customers = {
            name: db.execute(
                "INSERT INTO customers (shop_id, name) VALUES (%s, %s) RETURNING id", (shop_id, name)
            ).fetchone()[0]
            for name in CUSTOMERS
        }

        sales, lines, ledger = [], [], []
        balance = dict.fromkeys(CUSTOMERS, 0)
        for days_ago in range(89, -1, -1):
            opening = (now - timedelta(days=days_ago)).replace(hour=8, minute=0, second=0, microsecond=0)
            busy = 14 if opening.weekday() >= 5 else 9  # Saturday and Sunday are busier
            for _ in range(random.randint(busy - 4, busy + 4)):
                sold_at = opening + timedelta(minutes=random.randint(0, 13 * 60))
                if sold_at > now:
                    continue  # no sales from the future
                sale_id = uuid.uuid4()
                chosen = {i[0]: i for i in random.choices(ITEMS, weights=[i[3] for i in ITEMS], k=random.randint(1, 4))}
                total = 0
                for name, price, _, _ in chosen.values():
                    qty = random.choice([1, 1, 1, 2, 2, 3])
                    amount = qty * price * 100
                    total += amount
                    lines.append((shop_id, sale_id, products[name], name, qty, amount))
                mode = random.choices(["cash", "upi", "udhaar"], weights=[5, 4, 1])[0]
                who = random.choice(CUSTOMERS) if mode == "udhaar" else None
                sales.append((sale_id, shop_id, user_id, customers.get(who), mode, total, uuid.uuid4(), sold_at))
                if who:
                    balance[who] += total
                    ledger.append((shop_id, customers[who], "udhaar", total, sale_id, user_id, sold_at))

            # Now and then somebody pays back a part, in full 10s.
            who = random.choice(CUSTOMERS)
            payment = (balance[who] * random.choice([5, 7, 10]) // 10) // 1000 * 1000
            paid_at = opening + timedelta(hours=13, minutes=30)
            if payment > 0 and random.random() < 0.3 and paid_at <= now:
                balance[who] -= payment
                ledger.append((shop_id, customers[who], "payment", -payment, None, user_id, paid_at))

        with db.cursor() as cur:
            cur.executemany(
                "INSERT INTO sales (id, shop_id, created_by, customer_id, payment_mode, total_paise, request_id, sold_at)"
                " VALUES (%s, %s, %s, %s, %s, %s, %s, %s)", sales)
            cur.executemany(
                "INSERT INTO sale_items (shop_id, sale_id, product_id, name, qty, line_total_paise)"
                " VALUES (%s, %s, %s, %s, %s, %s)", lines)
            cur.executemany(
                "INSERT INTO ledger_entries (shop_id, customer_id, kind, amount_paise, sale_id, created_by, created_at)"
                " VALUES (%s, %s, %s, %s, %s, %s, %s)", ledger)

    print(f"Demo shop ready: {len(sales)} sales, {len(lines)} lines, {len(ledger)} udhaar entries.")
    print(f"Log in with  {DEMO_EMAIL}  /  {DEMO_PASSWORD}")


if __name__ == "__main__":
    main()

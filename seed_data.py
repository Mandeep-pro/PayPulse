"""Generate realistic, repeatable demo transactions for PayPulse."""

import argparse
import random
from calendar import monthrange
from datetime import date, datetime, timedelta

from app import app, db
from models import Transaction, db


LEGACY_SEED_PREFIX = "[PayPulse Seed] "


class SeededTransaction(db.Model):
    __tablename__ = "seeded_transactions"

    transaction_id = db.Column(
        db.Integer,
        db.ForeignKey("transactions.id", ondelete="CASCADE"),
        primary_key=True,
    )


def _month_dates(start: date, end: date):
    cursor = date(start.year, start.month, 1)
    while cursor <= end:
        yield cursor
        cursor = date(cursor.year + (cursor.month == 12), cursor.month % 12 + 1, 1)


def generate_seed_transactions(today: date | None = None):
    """Create about twelve months of varied INR-denominated transaction data."""
    today = today or date.today()
    start = today - timedelta(days=364)
    rng = random.Random(2026)
    transactions = []

    def add(day, amount, category, description, transaction_type="expense"):
        transactions.append(Transaction(
            amount=round(amount, 2),
            category=category,
            description=description,
            date=datetime.combine(day, datetime.min.time()),
            transaction_type=transaction_type,
        ))

    for month in _month_dates(start, today):
        month_end = date(month.year, month.month, monthrange(month.year, month.month)[1])
        salary_day = min(1, monthrange(month.year, month.month)[1])
        rent_day = min(5, monthrange(month.year, month.month)[1])
        if start <= date(month.year, month.month, salary_day) <= today:
            add(date(month.year, month.month, salary_day), rng.randint(72000, 82000),
                "Salary", "Monthly salary", "income")
        if start <= date(month.year, month.month, rent_day) <= today:
            add(date(month.year, month.month, rent_day), rng.randint(22000, 27000),
                "Bills", "Monthly rent")
        if rng.random() < 0.35 and month_end >= start:
            purchase_day = rng.randint(10, month_end.day)
            purchase_date = date(month.year, month.month, purchase_day)
            if start <= purchase_date <= today:
                add(purchase_date, rng.randint(4500, 18000), "Shopping", "Occasional large purchase")

    day = start
    while day <= today:
        if day.weekday() == 5:
            add(day, rng.randint(900, 1900), "Food", "Weekly groceries")
        if day.weekday() in (5, 6):
            for _ in range(rng.randint(1, 2)):
                category = rng.choice(("Food", "Entertainment", "Transport"))
                amount = {
                    "Food": rng.randint(250, 1100),
                    "Entertainment": rng.randint(400, 2200),
                    "Transport": rng.randint(180, 850),
                }[category]
                add(day, amount, category, f"Weekend {category.lower()} spending")
        elif rng.random() < 0.48:
            category = rng.choice(("Food", "Transport", "Bills", "Healthcare"))
            amount = {
                "Food": rng.randint(120, 650),
                "Transport": rng.randint(100, 550),
                "Bills": rng.randint(250, 1600),
                "Healthcare": rng.randint(300, 1800),
            }[category]
            add(day, amount, category, f"{category} purchase")
        day += timedelta(days=1)

    return transactions


def seed_database(clear_only: bool = False):
    with app.app_context():
        db.create_all()
        seeded_ids = [
            row.transaction_id for row in SeededTransaction.query.all()
        ]
        SeededTransaction.query.delete(synchronize_session=False)
        if seeded_ids:
            Transaction.query.filter(Transaction.id.in_(seeded_ids)).delete(
                synchronize_session=False
            )
        Transaction.query.filter(
            Transaction.description.startswith(LEGACY_SEED_PREFIX)
        ).delete(synchronize_session=False)
        if clear_only:
            db.session.commit()
            print("Removed existing PayPulse seed transactions.")
            return

        transactions = generate_seed_transactions()
        db.session.add_all(transactions)
        db.session.flush()
        db.session.add_all(
            SeededTransaction(transaction_id=transaction.id)
            for transaction in transactions
        )
        db.session.commit()
        print(f"Replaced seed data with {len(transactions)} transactions.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--clear",
        action="store_true",
        help="remove existing PayPulse seed transactions without generating new ones",
    )
    seed_database(clear_only=parser.parse_args().clear)

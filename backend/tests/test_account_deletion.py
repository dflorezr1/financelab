import unittest
from decimal import Decimal
from uuid import UUID, uuid4
from datetime import date

from sqlalchemy import create_engine, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.features.accounts.service import delete_account
from app.features.accounts.repository import get_account
from app.features.transactions.schemas import TransactionCreate, TransactionUpdate
from app.features.transactions.models import TransactionType
from app.features.transactions.service import (
    create_transaction,
    delete_transaction,
    update_transaction,
)
import app.features.users.models  # Register the referenced users table.


class AccountDeletionTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://")
        with self.engine.begin() as connection:
            connection.exec_driver_sql("PRAGMA foreign_keys=ON")
            connection.exec_driver_sql(
                """
                CREATE TABLE accounts (
                    id CHAR(32) PRIMARY KEY, user_id CHAR(32) NOT NULL,
                    name TEXT NOT NULL, type TEXT NOT NULL, currency TEXT NOT NULL,
                    icon TEXT, initial_balance NUMERIC NOT NULL,
                    initial_balance_date DATE NOT NULL, is_archived BOOLEAN NOT NULL,
                    created_at DATETIME NOT NULL, updated_at DATETIME NOT NULL,
                    UNIQUE (user_id, id)
                )
                """
            )
            connection.exec_driver_sql(
                """
                CREATE TABLE transactions (
                    id CHAR(32) PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
                    user_id CHAR(32) NOT NULL,
                    type TEXT NOT NULL, amount NUMERIC NOT NULL,
                    source_account_id CHAR(32), target_account_id CHAR(32),
                    category_id CHAR(32), description TEXT, date DATE NOT NULL,
                    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (user_id, source_account_id)
                        REFERENCES accounts(user_id, id),
                    FOREIGN KEY (user_id, target_account_id)
                        REFERENCES accounts(user_id, id),
                    CHECK (
                        (type = 'INCOME' AND source_account_id IS NULL
                            AND target_account_id IS NOT NULL)
                        OR (type = 'EXPENSE' AND source_account_id IS NOT NULL
                            AND target_account_id IS NULL)
                        OR (type = 'TRANSFER' AND source_account_id IS NOT NULL
                            AND target_account_id IS NOT NULL
                            AND source_account_id <> target_account_id
                            AND category_id IS NULL)
                    )
                )
                """
            )
        self.session = Session(self.engine)
        self.user, self.other_user = uuid4(), uuid4()
        self.removed, self.remaining, self.other_account = uuid4(), uuid4(), uuid4()
        for owner, account in (
            (self.user, self.removed),
            (self.user, self.remaining),
            (self.other_user, self.other_account),
        ):
            self.session.execute(
                text(
                    """
                    INSERT INTO accounts VALUES (
                        :id, :user, 'Account', 'asset', 'EUR', NULL, 0,
                        '2020-01-01', 0, '2020-01-01', '2020-01-01'
                    )
                    """
                ),
                {"id": account.hex, "user": owner.hex},
            )
        self.session.commit()

    def tearDown(self):
        self.session.close()
        self.engine.dispose()

    def add_movement(self, owner, kind, source=None, target=None, amount="25.75"):
        movement_id = uuid4()
        self.session.execute(
            text(
                """
                INSERT INTO transactions VALUES (
                    :id, :user, :type, :amount, :source, :target,
                    NULL, 'test', '2024-01-01', '2024-01-01', '2024-01-01'
                )
                """
            ),
            {
                "id": movement_id.hex,
                "user": owner.hex,
                "type": kind,
                "amount": amount,
                "source": source.hex if source else None,
                "target": target.hex if target else None,
            },
        )
        return movement_id.hex

    def account_balance(self, account_id: UUID) -> Decimal:
        account = get_account(self.session, self.user, account_id)
        assert account is not None
        return account.balance

    def test_deletion_converts_transfers_and_removes_only_exclusive_movements(self):
        incoming = self.add_movement(
            self.user, "TRANSFER", self.removed, self.remaining
        )
        outgoing = self.add_movement(
            self.user, "TRANSFER", self.remaining, self.removed, amount="18.50"
        )
        self.add_movement(self.user, "INCOME", target=self.removed)
        self.add_movement(self.user, "EXPENSE", source=self.removed)
        untouched = self.add_movement(self.other_user, "INCOME", target=self.other_account)
        self.session.commit()
        remaining_account = get_account(self.session, self.user, self.remaining)
        self.assertIsNotNone(remaining_account)
        assert remaining_account is not None
        self.assertEqual(remaining_account.balance, Decimal("7.25"))

        self.assertTrue(delete_account(self.session, self.user, self.removed))
        remaining_account = get_account(self.session, self.user, self.remaining)
        self.assertIsNotNone(remaining_account)
        assert remaining_account is not None
        self.assertEqual(remaining_account.balance, Decimal("7.25"))
        rows = self.session.execute(
            text("SELECT id, type, source_account_id, target_account_id, amount FROM transactions")
        ).all()
        movements = {row.id: row for row in rows}
        self.assertEqual(set(movements), {incoming, outgoing, untouched})
        self.assertEqual(
            (movements[incoming].type, movements[incoming].source_account_id,
             movements[incoming].target_account_id, movements[incoming].amount),
            ("INCOME", None, self.remaining.hex, 25.75),
        )
        self.assertEqual(
            (movements[outgoing].type, movements[outgoing].source_account_id,
             movements[outgoing].target_account_id, movements[outgoing].amount),
            ("EXPENSE", self.remaining.hex, None, 18.5),
        )
        self.assertEqual(
            self.session.execute(text("SELECT count(*) FROM accounts")).scalar_one(),
            2,
        )

    def test_another_users_account_cannot_be_deleted(self):
        self.assertFalse(delete_account(self.session, self.user, self.other_account))
        self.assertEqual(
            self.session.execute(text("SELECT count(*) FROM accounts")).scalar_one(),
            3,
        )

    def test_failure_does_not_commit_partial_changes(self):
        movement = self.add_movement(
            self.user, "TRANSFER", self.removed, self.remaining
        )
        self.session.commit()
        self.session.execute(
            text(
                """
                CREATE TRIGGER prevent_account_deletion BEFORE DELETE ON accounts
                BEGIN SELECT RAISE(ABORT, 'blocked'); END
                """
            )
        )
        self.session.commit()

        with self.assertRaises(IntegrityError):
            delete_account(self.session, self.user, self.removed)
        self.session.rollback()
        row = self.session.execute(
            text("SELECT type, source_account_id FROM transactions WHERE id = :id"),
            {"id": movement},
        ).one()
        self.assertEqual((row.type, row.source_account_id), ("TRANSFER", self.removed.hex))

    def test_edit_and_delete_transfer_updates_both_balances(self):
        movement = UUID(hex=self.add_movement(
            self.user, "TRANSFER", self.removed, self.remaining
        ))
        self.session.commit()
        change = TransactionUpdate(
            amount=Decimal("10.50"), category_id=None,
            description=None, date=date(2024, 2, 1),
        )
        with self.assertRaisesRegex(ValueError, "Transfers cannot have a category"):
            update_transaction(self.session, self.user, movement, TransactionUpdate(
                amount=Decimal("10.50"), category_id=uuid4(), description=None,
                date=date(2024, 2, 1),
            ))
        self.session.execute(
            text("UPDATE accounts SET is_archived = 1 WHERE id = :id"),
            {"id": self.remaining.hex},
        )
        self.session.commit()
        self.assertIsNone(update_transaction(self.session, self.other_user, movement, change))
        updated = update_transaction(self.session, self.user, movement, change)
        self.assertIsNotNone(updated)
        assert updated is not None
        self.assertEqual(updated.type.value, "TRANSFER")
        self.assertEqual(updated.amount, Decimal("10.50"))
        self.assertEqual(self.account_balance(self.removed), Decimal("-10.50"))
        self.assertEqual(self.account_balance(self.remaining), Decimal("10.50"))

        self.assertFalse(delete_transaction(self.session, self.other_user, movement))
        self.assertTrue(delete_transaction(self.session, self.user, movement))
        self.assertEqual(self.account_balance(self.removed), Decimal("0"))
        self.assertEqual(self.account_balance(self.remaining), Decimal("0"))

    def test_edit_rejects_wrong_category_and_invalid_date(self):
        self.session.execute(text(
            "CREATE TABLE categories (id CHAR(32) PRIMARY KEY, user_id CHAR(32), "
            "name TEXT, type TEXT, icon TEXT, color TEXT)"
        ))
        category = uuid4()
        other_category = uuid4()
        expense_category = uuid4()
        self.session.execute(
            text("INSERT INTO categories VALUES (:id, :user, 'Income', 'INCOME', NULL, NULL)"),
            {"id": category.hex, "user": self.user.hex},
        )
        self.session.execute(
            text("INSERT INTO categories VALUES (:id, :user, 'Other', 'EXPENSE', NULL, NULL)"),
            {"id": other_category.hex, "user": self.other_user.hex},
        )
        self.session.execute(
            text("INSERT INTO categories VALUES (:id, :user, 'Food', 'EXPENSE', NULL, NULL)"),
            {"id": expense_category.hex, "user": self.user.hex},
        )
        movement = UUID(hex=self.add_movement(self.user, "EXPENSE", source=self.removed))
        self.session.commit()
        with self.assertRaisesRegex(ValueError, "Category type mismatch"):
            update_transaction(self.session, self.user, movement, TransactionUpdate(
                amount=Decimal("5"), category_id=category, description="changed",
                date=date(2024, 1, 1),
            ))
        with self.assertRaisesRegex(ValueError, "Invalid category"):
            update_transaction(self.session, self.user, movement, TransactionUpdate(
                amount=Decimal("5"), category_id=other_category, description=None,
                date=date(2024, 1, 1),
            ))
        with self.assertRaisesRegex(ValueError, "predates"):
            update_transaction(self.session, self.user, movement, TransactionUpdate(
                amount=Decimal("5"), category_id=None, description=None,
                date=date(2019, 1, 1),
            ))
        row = self.session.execute(
            text("SELECT amount, description FROM transactions WHERE id = :id"),
            {"id": movement.hex},
        ).one()
        self.assertEqual((row.amount, row.description), (25.75, "test"))
        updated = update_transaction(self.session, self.user, movement, TransactionUpdate(
            amount=Decimal("3.75"), category_id=expense_category, description="Lunch",
            date=date(2024, 2, 1),
        ))
        self.assertIsNotNone(updated)
        assert updated is not None
        self.assertEqual((updated.amount, updated.category_id, updated.description, updated.date),
                         (Decimal("3.75"), expense_category, "Lunch", date(2024, 2, 1)))

    def test_expense_can_be_created_with_no_description_or_category(self):
        created = create_transaction(
            self.session,
            self.user,
            TransactionCreate(
                type=TransactionType.EXPENSE,
                amount=Decimal("2.50"),
                source_account_id=self.removed,
                description=None,
                category_id=None,
                date=date(2024, 1, 1),
            ),
        )
        self.assertIsNone(created.description)
        self.assertIsNone(created.category_id)
        self.assertEqual(self.account_balance(self.removed), Decimal("-2.50"))


if __name__ == "__main__":
    unittest.main()

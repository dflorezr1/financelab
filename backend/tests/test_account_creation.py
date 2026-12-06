import unittest

from pydantic import ValidationError

from app.features.accounts.schemas import AccountCreate


class AccountCreationTests(unittest.TestCase):
    def test_only_ordinary_accounts_can_be_created(self):
        account = AccountCreate(name="Account", type="asset")
        self.assertEqual(account.type, "asset")
        with self.assertRaises(ValidationError):
            AccountCreate.model_validate({"name": "Account", "type": "liability"})


if __name__ == "__main__":
    unittest.main()

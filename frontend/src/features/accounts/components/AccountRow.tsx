import { useI18n } from "../../../shared/useI18n.ts";

import type { AccountRecord } from "../../../shared/utils/accountPresentation.ts";

import { Icon } from "../../../shared/Icons.tsx";
import { BankLogo } from "../../../shared/components/BankLogo.tsx";
import { MoneyAmount } from "../../../shared/components/MoneyAmount.tsx";
import { Button } from "../../../shared/components/Button.tsx";
import { useAmountVisibility } from "../../../shared/hooks/useAmountVisibility.ts";

import { findBankBrand } from "../bankBrands.tsx";
import type { useAccountForm } from "../hooks/useAccountForm.ts";

import styles from "./AccountRow.module.css";

export function AccountRow({
  account,
  form,
}: {
  account: AccountRecord;
  form: ReturnType<typeof useAccountForm>;
}) {
  const { locale, t } = useI18n();
  const { amountsHidden } = useAmountVisibility();

  const brand = findBankBrand(account.icon);

  const { beginEdit, archiveAccount } = form;

  const minorUnit =
    new Intl.NumberFormat(locale, {
      style: "currency",
      currency: account.currency,
    }).resolvedOptions().maximumFractionDigits ?? 2;

  return (
    <article className={styles.row} id={`account-${account.id}`} tabIndex={-1}>
      <span className={styles.icon}>
        {brand ? (
          <BankLogo brand={brand} />
        ) : account.icon?.trim() ? (
          <span aria-hidden="true">
            {account.icon.trim().charAt(0).toUpperCase()}
          </span>
        ) : (
          <Icon name="finance" />
        )}
      </span>

      <div className={styles.main}>
        <div>
          <h3>{account.name}</h3>

          <p>{account.type === "liability" ? t("liability") : t("asset")}</p>
        </div>

        {account.is_archived && (
          <span className={styles.badge}>{t("archived")}</span>
        )}
      </div>

      <strong className={styles.balance}>
        <MoneyAmount
          value={account.balance}
          currencyCode={account.currency}
          locale={locale}
          minorUnit={minorUnit}
          hidden={amountsHidden}
        />
      </strong>

      {!account.is_archived && (
        <details className={styles.menu}>
          <summary>{t("accountActions")}</summary>

          <div className={styles.menuItems}>
            <Button
              variant="secondary"
              onClick={(event) => {
                event.currentTarget.closest("details")?.removeAttribute("open");

                beginEdit(account);
              }}
              type="button"
            >
              {t("edit")}
            </Button>

            <Button
              variant="secondary"
              onClick={(event) => {
                event.currentTarget.closest("details")?.removeAttribute("open");

                void archiveAccount(account);
              }}
              type="button"
            >
              {t("archive")}
            </Button>
          </div>
        </details>
      )}
    </article>
  );
}

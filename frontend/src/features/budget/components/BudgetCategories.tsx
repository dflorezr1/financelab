import { Icon } from "../../../shared/Icons.tsx";
import { formatPercent } from "../../../shared/utils/budgetPresentation.ts";
import { Card } from "../../../shared/components/Card.tsx";
import { Button } from "../../../shared/components/Button.tsx";
import { MoneyAmount } from "../../../shared/components/MoneyAmount.tsx";
import { ProgressBar } from "../../../shared/components/ProgressBar.tsx";
import type { BudgetState } from "../hooks/useBudget.ts";
import styles from "./BudgetCategories.module.css";

export function BudgetCategories({
  state,
  canEdit,
}: {
  state: BudgetState;
  canEdit: boolean;
}) {
  const {
    t, data, hasBudget, availableCategories, hasUnbudgetedCategory,
    configureBudget, addBudgetLimit, openEditor, amountsHidden, locale,
  } = state;
  if (!data) return null;
  const moneyProps = {
    currencyCode: data.dashboard.currency_code,
    minorUnit: data.dashboard.currency_minor_unit,
    locale,
    hidden: amountsHidden,
  };
  return (
    <section aria-labelledby="budget-categories-title" className={styles.categories}>
      <div className={styles.heading}>
        <h2 id="budget-categories-title">{t("categoryBudgets")}</h2>
      </div>
      {!hasBudget ? (
        <Card className={styles.empty}>
          <p>{t("noBudgetLimits")}</p>
          {availableCategories.length === 0 && (
            <p>
              {t("noExpenseCategories")}
            </p>
          )}
        </Card>
      ) : (
        <Card
          aria-label={t("categoryBudgets")}
          className={styles.list}
          role="region"
          tabIndex={0}
        >
          {data.overview.items.map((item) => (
            <article
              className={styles.row}
              key={item.category_id}
            >
              <span className={styles.icon}>
                <Icon name="budget" />
              </span>
              <div className={styles.content}>
                <div className={styles.rowHeading}>
                  <strong>{item.category_name}</strong>
                  <span>
                    <MoneyAmount value={item.spent} {...moneyProps} /> /{" "}
                    <MoneyAmount value={item.amount} {...moneyProps} />
                  </span>
                </div>
                <div className={styles.detail}>
                  <ProgressBar
                    as="span"
                    className={styles.track}
                    fillClassName={item.over_budget || Number(item.percent) > 100 ? styles.overFill : undefined}
                    label={`${t("budgetProgress")}: ${item.category_name}`}
                    value={item.progress_width}
                    valueText={formatPercent(item.percent, locale)}
                  />
                  <span className={item.over_budget || Number(item.percent) > 100 ? styles.over : undefined}>
                    {formatPercent(item.percent, locale)}
                  </span>
                </div>
              </div>
              {canEdit && (
                <button
                  aria-label={`${t("editBudgetFor")} ${item.category_name}`}
                  className={styles.edit}
                  onClick={() => openEditor(item.category_id)}
                  type="button"
                >
                  <Icon name="edit" />
                </button>
              )}
            </article>
          ))}
        </Card>
      )}
      {canEdit && (
        <div className={styles.actions}>
          <Button
            variant="secondary"
            className={styles.configure}
            disabled={!hasBudget && !availableCategories.length}
            onClick={configureBudget}
          >
            <Icon name={hasBudget ? "edit" : "plus"} />
            {t(hasBudget ? "editBudgetLimits" : "configureBudget")}
          </Button>
          {hasBudget && hasUnbudgetedCategory && (
            <Button
              variant="secondary"
              aria-label={t("addBudgetLimit")}
              className={styles.add}
              onClick={addBudgetLimit}
            >
              <Icon name="plus" />
            </Button>
          )}
        </div>
      )}
    </section>
  );
}

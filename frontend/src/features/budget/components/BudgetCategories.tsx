import { Icon } from "../../../shared/Icons.tsx";
import { formatPercent } from "../../../shared/utils/budgetPresentation.ts";
import type { BudgetState } from "../hooks/useBudget.ts";

export function BudgetCategories({
  state,
  canEdit,
}: {
  state: BudgetState;
  canEdit: boolean;
}) {
  const {
    t, data, hasBudget, availableCategories, hasUnbudgetedCategory,
    configureBudget, addBudgetLimit, openEditor, money, locale,
  } = state;
  if (!data) return null;
  return (
    <section aria-labelledby="budget-categories-title" className="budget-categories">
      <div className="budget-categories__heading">
        <h2 id="budget-categories-title">{t("categoryBudgets")}</h2>
        {canEdit && (
          <div className="budget-categories__actions">
            <button
              aria-label={t(hasBudget ? "editBudgetLimits" : "configureBudget")}
              className="budget-add-button"
              disabled={!hasBudget && !availableCategories.length}
              onClick={configureBudget}
              type="button"
            >
              <Icon name={hasBudget ? "edit" : "plus"} />
              <span>
                {t(hasBudget ? "editBudgetLimits" : "configureBudget")}
              </span>
            </button>
            {hasBudget && hasUnbudgetedCategory && (
              <button
                aria-label={t("addBudgetLimit")}
                className="budget-add-more-button"
                onClick={addBudgetLimit}
                type="button"
              >
                <Icon name="plus" />
              </button>
            )}
          </div>
        )}
      </div>
      {!hasBudget ? (
        <div className="budget-empty-state">
          <p className="budget-empty">{t("noBudgetLimits")}</p>
          {availableCategories.length === 0 && (
            <p className="budget-empty__hint">
              {t("noExpenseCategories")}
            </p>
          )}
        </div>
      ) : (
        <div
          aria-label={t("categoryBudgets")}
          className="budget-category-list"
          role="region"
          tabIndex={0}
        >
          {data.overview.items.map((item) => (
            <article
              className={`budget-category${item.over_budget || Number(item.percent) > 100 ? " budget-category--over" : Number(item.percent) >= 80 ? " budget-category--warning" : ""}`}
              key={item.category_id}
            >
              <span className="budget-category__icon">
                <Icon name="budget" />
              </span>
              <div className="budget-category__content">
                <div className="budget-category__heading">
                  <strong>{item.category_name}</strong>
                  <span>
                    {money(item.spent)} / {money(item.amount)}
                  </span>
                </div>
                <div className="budget-category__detail">
                  <span
                    className="budget-category__track"
                    aria-hidden="true"
                  >
                    <span
                      style={{ width: `${item.progress_width}%` }}
                    />
                  </span>
                  <span>{formatPercent(item.percent, locale)}</span>
                </div>
              </div>
              {canEdit && (
                <button
                  aria-label={`${t("editBudgetFor")} ${item.category_name}`}
                  className="icon-button budget-category__edit"
                  onClick={() => openEditor(item.category_id)}
                  type="button"
                >
                  <Icon name="edit" />
                </button>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

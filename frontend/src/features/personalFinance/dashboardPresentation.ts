export type MonthlyCashFlow = {
  month: string;
  income: string;
  expenses: string;
  savings: string;
  savings_rate?: string | null;
};

export function currentMonthCashFlow(
  months: MonthlyCashFlow[],
  dateTo: string,
): MonthlyCashFlow | undefined {
  const dateToMonth = dateTo.slice(0, 7);
  return months.find((month) => month.month.slice(0, 7) === dateToMonth);
}

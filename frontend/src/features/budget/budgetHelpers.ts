export function normalizeBudgetInput(value: string): string | null {
  const normalized = value.trim().replace(",", ".");
  if (!/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/.test(normalized)) {
    return null;
  }
  const digits = normalized.replace(".", "");
  return /^0+$/.test(digits) ? null : normalized;
}

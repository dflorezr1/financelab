export function monthKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}-01`;
}

export function adjacentMonth(value: string, offset: number): string {
  const [year = 0, month = 1] = value.slice(0, 7).split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1 + offset, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-01`;
}

export function monthEnd(value: string): string {
  const [year = 0, month = 1] = value.slice(0, 7).split("-").map(Number);
  const date = new Date(Date.UTC(year, month, 0));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

export function formatPercent(
  value: string | null,
  locale: "en" | "es",
): string {
  if (value === null) {
    return "—";
  }

  const localized = locale === "es" ? value.replace(".", ",") : value;

  return `${localized}%`;
}

export function formatMonth(
  value: string,
  locale: "en" | "es",
  includeYear = true,
): string {
  const date = new Date(`${value.slice(0, 7)}-01T00:00:00Z`);
  return new Intl.DateTimeFormat(locale === "es" ? "es-ES" : "en-US", {
    month: "long",
    ...(includeYear ? { year: "numeric" } : {}),
    timeZone: "UTC",
  }).format(date);
}

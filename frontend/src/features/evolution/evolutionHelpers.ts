import type { CallbackDataParams } from "echarts/types/dist/shared";

export function monthLabel(value: string, locale: "en" | "es"): string {
  return new Intl.DateTimeFormat(locale === "es" ? "es-ES" : "en-US", {
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  }).format(new Date(`${value.slice(0, 7)}-01T00:00:00Z`));
}

export function formatRate(value: string | null, locale: "en" | "es"): string {
  if (value === null) {
    return "—";
  }
  return `${locale === "es" ? value.replace(".", ",") : value}%`;
}

export function tooltipItems(
  params: CallbackDataParams | CallbackDataParams[],
): CallbackDataParams[] {
  return Array.isArray(params) ? params : [params];
}

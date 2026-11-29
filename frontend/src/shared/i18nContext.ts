import { createContext } from "react";

import type { ModuleId } from "./navigation.ts";

export type Locale = "en" | "es";

export type TranslationKey =
  | "brandTagline"
  | "developmentWorkspace"
  | "mainNavigation"
  | "workspace"
  | "intelligence"
  | "system"
  | "searchPlaceholder"
  | "searchLabel"
  | "applicationStatus"
  | "apiConnected"
  | "apiUnavailable"
  | "checkingApi"
  | "development"
  | "language"
  | "expandSidebar"
  | "collapseSidebar"
  | "openNavigation"
  | "closeNavigation"
  | "overviewSubtitle"
  | "personalFinanceSubtitle"
  | "portfolioSubtitle"
  | "marketsSubtitle"
  | "researchSubtitle"
  | "riskSubtitle"
  | "quantLabSubtitle"
  | "aiAssistantSubtitle"
  | "settingsSubtitle"
  | "overviewSection"
  | "portfolioValue"
  | "marketOverview"
  | "recentActivity"
  | "noPortfolio"
  | "noMarketData"
  | "noActivity"
  | "modulePreviewTitle"
  | "modulePreviewDescription"
  | "noMarketFeed"
  | "searchResults"
  | "noSearchResults"
  | "languageEnglish"
  | "languageSpanish";

export type I18nContextValue = {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: TranslationKey | ModuleId) => string;
};

export const I18nContext = createContext<I18nContextValue | null>(null);

import { createContext } from "react";

import type { NavigationId } from "./navigation.ts";
import type { englishMessages } from "./i18n.tsx";

export type Locale = "en" | "es";

export type TranslationKey = keyof typeof englishMessages;

export type I18nContextValue = {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: TranslationKey | NavigationId) => string;
};

export const I18nContext = createContext<I18nContextValue | null>(null);

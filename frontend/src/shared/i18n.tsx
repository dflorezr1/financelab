import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

import type { ModuleId } from "./navigation.ts";
import { I18nContext } from "./i18nContext.ts";
import type {
  I18nContextValue,
  Locale,
  TranslationKey,
} from "./i18nContext.ts";

type Messages = Record<TranslationKey, string> &
  Record<ModuleId, string>;

const messages: Record<Locale, Messages> = {
  en: {
    brandTagline: "Financial intelligence",
    developmentWorkspace: "Development workspace",
    mainNavigation: "Main navigation",
    workspace: "Workspace",
    intelligence: "Intelligence",
    system: "System",
    searchPlaceholder: "Search anything...",
    searchLabel: "Search modules",
    applicationStatus: "Application status",
    apiConnected: "API connected",
    apiUnavailable: "API unavailable",
    checkingApi: "Checking API",
    development: "Development",
    language: "Language",
    expandSidebar: "Expand sidebar",
    collapseSidebar: "Collapse sidebar",
    openNavigation: "Open navigation",
    closeNavigation: "Close navigation",
    overview: "Overview",
    personalFinance: "Personal Finance",
    portfolio: "Portfolio",
    markets: "Markets",
    research: "Research",
    risk: "Risk",
    quantLab: "Quant Lab",
    aiAssistant: "AI Assistant",
    settings: "Settings",
    overviewSubtitle: "A clear view of your financial workspace.",
    personalFinanceSubtitle:
      "A home for your personal finance overview and planning.",
    portfolioSubtitle: "Your portfolio analysis workspace.",
    marketsSubtitle: "Market context and instruments in one place.",
    researchSubtitle: "A workspace for investment research and ideas.",
    riskSubtitle: "Tools for understanding portfolio risk.",
    quantLabSubtitle: "A workspace for quantitative exploration.",
    aiAssistantSubtitle:
      "An assistant for exploring financial questions thoughtfully.",
    settingsSubtitle: "Manage your workspace preferences.",
    overviewSection: "Workspace overview",
    portfolioValue: "Portfolio value",
    marketOverview: "Market overview",
    recentActivity: "Recent activity",
    noPortfolio: "No portfolio connected",
    noMarketData: "Market data not connected",
    noActivity: "No recent activity",
    modulePreviewTitle: "This module is taking shape",
    modulePreviewDescription:
      "This is a placeholder for the {module} workspace. No financial calculations or market data are shown here.",
    noMarketFeed: "No market feed is connected",
    searchResults: "Modules",
    noSearchResults: "No matching modules",
    languageEnglish: "English",
    languageSpanish: "Spanish",
  },
  es: {
    brandTagline: "Inteligencia financiera",
    developmentWorkspace: "Espacio de desarrollo",
    mainNavigation: "Navegación principal",
    workspace: "Espacio de trabajo",
    intelligence: "Inteligencia",
    system: "Sistema",
    searchPlaceholder: "Buscar...",
    searchLabel: "Buscar módulos",
    applicationStatus: "Estado de la aplicación",
    apiConnected: "API conectada",
    apiUnavailable: "API no disponible",
    checkingApi: "Comprobando API",
    development: "Desarrollo",
    language: "Idioma",
    expandSidebar: "Expandir navegación",
    collapseSidebar: "Contraer navegación",
    openNavigation: "Abrir navegación",
    closeNavigation: "Cerrar navegación",
    overview: "Resumen",
    personalFinance: "Finanzas personales",
    portfolio: "Cartera",
    markets: "Mercados",
    research: "Investigación",
    risk: "Riesgo",
    quantLab: "Laboratorio cuantitativo",
    aiAssistant: "Asistente de IA",
    settings: "Configuración",
    overviewSubtitle: "Una vista clara de tu espacio financiero.",
    personalFinanceSubtitle:
      "Un espacio para tus finanzas personales y planificación.",
    portfolioSubtitle: "Tu espacio de análisis de cartera.",
    marketsSubtitle: "Contexto de mercado e instrumentos en un solo lugar.",
    researchSubtitle: "Un espacio para investigar inversiones e ideas.",
    riskSubtitle: "Herramientas para comprender el riesgo de cartera.",
    quantLabSubtitle: "Un espacio para la exploración cuantitativa.",
    aiAssistantSubtitle:
      "Un asistente para explorar preguntas financieras con criterio.",
    settingsSubtitle: "Administra las preferencias de tu espacio.",
    overviewSection: "Resumen del espacio",
    portfolioValue: "Valor de cartera",
    marketOverview: "Resumen del mercado",
    recentActivity: "Actividad reciente",
    noPortfolio: "No hay una cartera conectada",
    noMarketData: "Datos de mercado no conectados",
    noActivity: "Sin actividad reciente",
    modulePreviewTitle: "Este módulo está en preparación",
    modulePreviewDescription:
      "Este es un marcador para el espacio de {module}. Aquí no se muestran cálculos financieros ni datos de mercado.",
    noMarketFeed: "No hay una fuente de mercado conectada",
    searchResults: "Módulos",
    noSearchResults: "No se encontraron módulos",
    languageEnglish: "Inglés",
    languageSpanish: "Español",
  },
};

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocale] = useState<Locale>("en");
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      setLocale,
      t: (key) => messages[locale][key],
    }),
    [locale],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}


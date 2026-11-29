import type { IconName } from "./Icons.tsx";

export type ModuleId =
  | "overview"
  | "personalFinance"
  | "portfolio"
  | "markets"
  | "research"
  | "risk"
  | "quantLab"
  | "aiAssistant"
  | "settings";

export type NavigationItem = {
  id: ModuleId;
  path: string;
  icon: IconName;
};

export const navigationGroups: {
  id: "workspace" | "intelligence" | "system";
  items: NavigationItem[];
}[] = [
  {
    id: "workspace",
    items: [
      { id: "overview", path: "/", icon: "overview" },
      { id: "personalFinance", path: "/personal-finance", icon: "finance" },
      { id: "portfolio", path: "/portfolio", icon: "portfolio" },
    ],
  },
  {
    id: "intelligence",
    items: [
      { id: "markets", path: "/markets", icon: "markets" },
      { id: "research", path: "/research", icon: "research" },
      { id: "risk", path: "/risk", icon: "risk" },
      { id: "quantLab", path: "/quant-lab", icon: "quant" },
      { id: "aiAssistant", path: "/ai-assistant", icon: "assistant" },
    ],
  },
  {
    id: "system",
    items: [{ id: "settings", path: "/settings", icon: "settings" }],
  },
];

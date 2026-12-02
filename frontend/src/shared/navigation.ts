import type { IconName } from "./Icons.tsx";

export type ModuleId =
  | "home"
  | "movements"
  | "budget"
  | "evolution"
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
      { id: "home", path: "/personal-finance", icon: "home" },
      {
        id: "movements",
        path: "/personal-finance/transactions",
        icon: "transfer",
      },
      { id: "budget", path: "/budget", icon: "pie" },
      {
        id: "evolution",
        path: "/personal-finance/evolution",
        icon: "evolution",
      },
    ],
  },
];

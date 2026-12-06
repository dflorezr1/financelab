import type { IconName } from "./Icons.tsx";

export type NavigationId =
  | "home"
  | "movements"
  | "budget"
  | "evolution";

export type NavigationItem = {
  id: NavigationId;
  path: string;
  icon: IconName;
};

export const navigationItems: NavigationItem[] = [
  { id: "home", path: "/home", icon: "home" },
  { id: "movements", path: "/transactions", icon: "transfer" },
  { id: "budget", path: "/budget", icon: "pie" },
  { id: "evolution", path: "/evolution", icon: "evolution" },
];

import type { SVGProps } from "react";
import type { ReactNode } from "react";

export type IconName =
  | "overview"
  | "home"
  | "pie"
  | "budget"
  | "evolution"
  | "finance"
  | "portfolio"
  | "markets"
  | "research"
  | "risk"
  | "quant"
  | "assistant"
  | "settings"
  | "chevron"
  | "search"
  | "menu"
  | "close"
  | "globe"
  | "spark"
  | "arrow"
  | "empty"
  | "command"
  | "plus"
  | "logout"
  | "edit"
  | "income"
  | "expense"
  | "transfer"
  | "calendar"
  | "cash"
  | "safe"
  | "tag"
  | "account"
  | "eye"
  | "eyeOff";

type IconProps = SVGProps<SVGSVGElement> & {
  name: IconName;
};

const paths: Record<IconName, ReactNode> = {
  home: (
    <>
      <path d="M3 10.5 12 3l9 7.5M5 9v11h14V9" />
      <path d="M9.5 20v-6h5v6" />
    </>
  ),
  pie: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 3v9h9" />
    </>
  ),
  budget: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <path d="M7 9h10M7 13h5m-5 3h8" />
    </>
  ),
  evolution: (
    <>
      <path d="M3 17.5 8.3 12l3.8 3.4L19.5 7" />
      <path d="M15.5 7h4v4M3 21h18" />
    </>
  ),
  overview: (
    <>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="3.5" width="7" height="4" rx="1.5" />
      <rect x="13.5" y="10.5" width="7" height="10" rx="1.5" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
    </>
  ),
  finance: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <path d="M3 9h18M7 15h4" />
    </>
  ),
  portfolio: (
    <>
      <path d="M4 20V10m5 10V4m5 16v-7m5 7V7" />
      <path d="M2.5 20.5h19" />
    </>
  ),
  markets: (
    <>
      <path d="M3 17.5 8.3 12l3.8 3.4L19.5 7" />
      <path d="M15.5 7h4v4" />
      <path d="M3 21h18" />
    </>
  ),
  research: (
    <>
      <circle cx="10.8" cy="10.8" r="6.8" />
      <path d="m16 16 4.5 4.5M8 11h5.5m-2.75-2.75v5.5" />
    </>
  ),
  risk: (
    <>
      <path d="m12 3 8 3.5v5.3c0 4.1-3.1 7.7-8 9.2-4.9-1.5-8-5.1-8-9.2V6.5L12 3Z" />
      <path d="M12 8v5m0 3h.01" />
    </>
  ),
  quant: (
    <>
      <path d="M5 4.5h14M5 12h14M5 19.5h14" />
      <circle cx="9" cy="4.5" r="2" />
      <circle cx="15" cy="12" r="2" />
      <circle cx="11" cy="19.5" r="2" />
    </>
  ),
  assistant: (
    <>
      <path d="M12 3.5 14 9l5.5 2-5.5 2-2 5.5L10 13l-5.5-2L10 9l2-5.5Z" />
      <path d="m19 15 .9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15Z" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="m19.4 15 .1.1a1.8 1.8 0 1 1-2.5 2.5l-.1-.1a1.8 1.8 0 0 0-3 .8v.2a1.8 1.8 0 1 1-3.6 0v-.2a1.8 1.8 0 0 0-3-.8l-.1.1a1.8 1.8 0 1 1-2.5-2.5l.1-.1a1.8 1.8 0 0 0-.8-3H4a1.8 1.8 0 1 1 0-3.6h.2a1.8 1.8 0 0 0 .8-3l-.1-.1a1.8 1.8 0 1 1 2.5-2.5l.1.1a1.8 1.8 0 0 0 3-.8V2a1.8 1.8 0 1 1 3.6 0v.2a1.8 1.8 0 0 0 3 .8l.1-.1a1.8 1.8 0 1 1 2.5 2.5l-.1.1a1.8 1.8 0 0 0 .8 3h.2a1.8 1.8 0 1 1 0 3.6H20a1.8 1.8 0 0 0-.6 3Z" />
    </>
  ),
  chevron: <path d="m9 18 6-6-6-6" />,
  search: (
    <>
      <circle cx="10.8" cy="10.8" r="6.8" />
      <path d="m16 16 4.5 4.5" />
    </>
  ),
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  globe: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3.5 12h17M12 3c2.3 2.5 3.4 5.5 3.4 9s-1.1 6.5-3.4 9c-2.3-2.5-3.4-5.5-3.4-9S9.7 5.5 12 3Z" />
    </>
  ),
  spark: (
    <>
      <path d="m12 3 1.5 5.5L19 10l-5.5 1.5L12 17l-1.5-5.5L5 10l5.5-1.5L12 3Z" />
      <path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z" />
    </>
  ),
  arrow: (
    <>
      <path d="M5 12h14m-6-6 6 6-6 6" />
    </>
  ),
  empty: (
    <>
      <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
      <path d="M8 9h8M8 13h5m-5 3h8" />
    </>
  ),
  command: (
    <>
      <path d="M9 7V5a2 2 0 1 0-2 2h10a2 2 0 1 0-2-2v14a2 2 0 1 0 2-2H7a2 2 0 1 0 2 2V7Z" />
    </>
  ),
  plus: <path d="M12 5v14m-7-7h14" />,
  logout: (
    <>
      <path d="M10 17l5-5-5-5m5 5H3" />
      <path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" />
    </>
  ),
  edit: (
    <>
      <path d="m15 5 4 4M4 20l4.3-.9L19 8.4 15.6 5 4.9 15.7 4 20Z" />
    </>
  ),
  income: (
    <>
      <path d="M12 4v15m-6-6 6 6 6-6" />
    </>
  ),
  expense: (
    <>
      <path d="M12 20V5m6 6-6-6-6 6" />
    </>
  ),
  transfer: (
    <>
      <path d="M4 8h15l-3-3m4 11H5l3 3" />
    </>
  ),
  cash: (
    <>
      <rect height="10" rx="1.5" width="18" x="3" y="9" />
      <path d="M6 9V7a1.5 1.5 0 0 1 1.5-1.5h12A1.5 1.5 0 0 1 21 7v6" />
      <circle cx="12" cy="14" r="2.3" />
    </>
  ),
  safe: (
    <>
      <rect height="15" rx="2" width="18" x="3" y="4" />
      <circle cx="11" cy="11.5" r="3" />
      <path d="M11 9.5v2l1.3.8M18 8v7M7 19v2m10-2v2" />
    </>
  ),
  calendar: (
    <>
      <rect x="3.5" y="5" width="17" height="16" rx="2" />
      <path d="M7.5 3v4m9-4v4M3.5 10h17" />
    </>
  ),
  tag: (
    <>
      <path d="M20 13 13 20l-9-9V4h7l9 9Z" />
      <circle cx="8" cy="8" r="1" />
    </>
  ),
  account: (
    <>
      <path d="M3 20h18M5 20V9l7-5 7 5v11M8 11v2m4-2v2m4-2v2M8 16v4m8-4v4" />
    </>
  ),
  eye: (
    <>
      <path d="M2.5 12s3.4-6 9.5-6 9.5 6 9.5 6-3.4 6-9.5 6-9.5-6-9.5-6Z" />
      <circle cx="12" cy="12" r="2.5" />
    </>
  ),
  eyeOff: (
    <>
      <path d="m3 3 18 18M10.6 6.2A10.7 10.7 0 0 1 12 6c6.1 0 9.5 6 9.5 6a15 15 0 0 1-3.1 3.6M6.2 6.2C3.9 7.6 2.5 12 2.5 12s3.4 6 9.5 6c1 0 1.9-.2 2.7-.5" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
    </>
  ),
};

export function Icon({ name, ...props }: IconProps) {
  return (
    <svg
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.65"
      viewBox="0 0 24 24"
      {...props}
    >
      {paths[name]}
    </svg>
  );
}

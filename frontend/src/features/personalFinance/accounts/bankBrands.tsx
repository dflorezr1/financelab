import { Icon } from "../../../shared/Icons.tsx";
import type { IconName } from "../../../shared/Icons.tsx";

export type BankBrand = {
  icon?: IconName;
  id: string;
  label: string;
  mark: string;
  background: string;
  color: string;
};

const brandData: [string, string, string, string][] = [
  ["Revolut", "R", "#191c1f", "#ffffff"],
  ["Sabadell", "S", "#0a6fb7", "#ffffff"],
  ["BBVA", "BBVA", "#004481", "#ffffff"],
  ["Santander", "S", "#ec0000", "#ffffff"],
  ["Bankia", "B", "#d6006e", "#ffffff"],
  ["CaixaBank", "CB", "#0073b7", "#ffcc00"],
  ["Bankinter", "BK", "#ff6a00", "#ffffff"],
  ["Openbank", "OB", "#e30613", "#ffffff"],
  ["Unicaja", "U", "#00a859", "#ffffff"],
  ["Ibercaja", "IC", "#0072ce", "#ffffff"],
  ["ING", "ING", "#ff6200", "#ffffff"],
  ["JPMorgan Chase", "JPM", "#117aca", "#ffffff"],
  ["Bank of America", "BoA", "#e31837", "#012169"],
  ["Citi", "C", "#056dae", "#ffffff"],
  ["Wells Fargo", "WF", "#d71e28", "#ffcd41"],
  ["Goldman Sachs", "GS", "#6e9bd1", "#ffffff"],
  ["Morgan Stanley", "MS", "#0b2a4a", "#ffffff"],
  ["HSBC", "H", "#db0011", "#ffffff"],
  ["Barclays", "B", "#00aeef", "#ffffff"],
  ["Lloyds", "L", "#006a4d", "#ffffff"],
  ["NatWest", "NW", "#42145f", "#ffffff"],
  ["Standard Chartered", "SC", "#0473ea", "#ffffff"],
  ["BNP Paribas", "BNP", "#00915a", "#ffffff"],
  ["Crédit Agricole", "CA", "#00a2a2", "#ffffff"],
  ["Société Générale", "SG", "#e9041e", "#000000"],
  ["Deutsche Bank", "DB", "#0018a8", "#ffffff"],
  ["Commerzbank", "CZ", "#ffcc00", "#003d2e"],
  ["UBS", "UBS", "#e60000", "#ffffff"],
  ["Intesa Sanpaolo", "IS", "#00a14b", "#ffffff"],
  ["UniCredit", "UC", "#e2001a", "#ffffff"],
  ["ICBC", "IC", "#c4161c", "#ffffff"],
  ["China Construction Bank", "CCB", "#003e8a", "#ffffff"],
  ["Agricultural Bank of China", "ABC", "#009a66", "#ffffff"],
  ["Bank of China", "BOC", "#a6192e", "#ffffff"],
  ["MUFG", "MU", "#d5001c", "#ffffff"],
  ["Nubank", "Nu", "#820ad1", "#ffffff"],
  ["N26", "N26", "#36a18b", "#ffffff"],
  ["Monzo", "M", "#ff4f40", "#14233c"],
  ["Wise", "W", "#9fe870", "#163300"],
  ["Chime", "Ch", "#1ec677", "#ffffff"],
  ["PayPal", "PP", "#003087", "#ffffff"],
  ["Bitunix", "BX", "#0f1b2d", "#2fe0a1"],
  ["Binance", "BN", "#f0b90b", "#1e2329"],
  ["Coinbase", "CB", "#0052ff", "#ffffff"],
  ["Kraken", "K", "#5741d9", "#ffffff"],
  ["Bybit", "BY", "#17181e", "#f7a600"],
  ["OKX", "OKX", "#000000", "#ffffff"],
  ["KuCoin", "KC", "#23af91", "#ffffff"],
  ["Bitget", "BG", "#00f0ff", "#0b0e11"],
  ["Crypto.com", "CR", "#002d74", "#ffffff"],
  ["Bitstamp", "BS", "#2fa557", "#ffffff"],
  ["Interactive Brokers", "IB", "#d81222", "#ffffff"],
  ["eToro", "eT", "#13c636", "#ffffff"],
  ["Trading 212", "T212", "#00a2e8", "#ffffff"],
  ["Degiro", "DG", "#0a4cff", "#ffffff"],
  ["Trade Republic", "TR", "#111111", "#ffffff"],
  ["MyInvestor", "MI", "#6a1b9a", "#ffffff"],
  ["Charles Schwab", "CS", "#00a0df", "#ffffff"],
  ["Fidelity", "F", "#4a8b2c", "#ffffff"],
  ["Vanguard", "V", "#96151d", "#ffffff"],
  ["Robinhood", "RH", "#00c805", "#000000"],
]; 

const iconBrands: BankBrand[] = [
  { id: "efectivo", label: "Efectivo", mark: "", icon: "cash", background: "#e6f5ea", color: "#168043" },
  { id: "caja-fuerte", label: "Caja fuerte", mark: "", icon: "safe", background: "#2d3b34", color: "#ffffff" },
];

export const bankBrands: BankBrand[] = iconBrands.concat(brandData.map(
  ([label, mark, background, color]) => ({
    id: label.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    label,
    mark,
    background,
    color,
  }),
));

function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

export function findBankBrand(institution: string | null): BankBrand | null {
  const key = normalize(institution ?? "");
  if (!key) {
    return null;
  }
  const alias = key === "ibkr" ? "interactivebrokers" : key;
  return bankBrands.find((brand) => normalize(brand.label) === alias) ?? null;
}

export function searchBankBrands(query: string): BankBrand[] {
  const key = normalize(query);
  return key
    ? bankBrands.filter((brand) => normalize(brand.label).includes(key))
    : bankBrands;
}

export function BankLogo({ brand }: { brand: BankBrand }) {
  return (
    <span
      aria-hidden="true"
      className="bank-logo"
      data-long={brand.mark.length > 2 ? "true" : undefined}
      style={{ background: brand.background, color: brand.color }}
    >
      {brand.icon ? <Icon name={brand.icon} /> : brand.mark}
    </span>
  );
}

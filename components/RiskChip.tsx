import { IconInfo } from "./Icons";
export type Chip = { id: string; level: "ok" | "watch" | "high" | "info"; title: string; detail: string };
export default function RiskChip({ c }: { c: Chip }) {
  return (
    <details className={"risk risk-" + c.level}>
      <summary><i aria-hidden="true" />{c.title}<IconInfo width={16} height={16} /></summary>
      <p>{c.detail}</p>
    </details>
  );
}

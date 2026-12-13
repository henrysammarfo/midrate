"use client";
import { useEffect, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Hero, { type HeroMeta } from "./Hero";
import WalletPicker from "./WalletPicker";
import { IconAlerts, IconHistory, IconRates, IconSwap } from "./Icons";
import { reducedMotion, setUnit, startLenis } from "@/lib/motion";

export const TABS = [
  { href: "/swap", label: "Swap", Icon: IconSwap },
  { href: "/rates", label: "Rates", Icon: IconRates },
  { href: "/alerts", label: "Alerts", Icon: IconAlerts },
  { href: "/history", label: "History", Icon: IconHistory },
];

const META: Record<string, HeroMeta> = {
  "/": { l1: "Know the real rate.", l2: "Then swap.", p: "Turn dollar stablecoins into euros, pounds, Swiss francs, Mexican pesos or Singapore dollars on Solana, and see exactly what you lose at your size before you sign.", cta: { text: "Check a swap", to: "/swap" } },
  "/swap": { l1: "Check the cost.", l2: "Then sign.", p: "The fair rate from Coingecko, the best live route on Solana, and the gap between them in real money." },
  "/rates": { l1: "Five currencies.", l2: "One honest table.", p: "What $500 and $20,000 really cost in each local stablecoin on Solana right now, and whether each coin is holding its value." },
  "/alerts": { l1: "Tell me when", l2: "it gets cheap.", p: "Pick a currency, an amount and the most you are willing to lose. Midrate checks every 10 minutes and shows hits here." },
  "/history": { l1: "Quoted versus", l2: "what you got.", p: "Every swap you sign through Midrate, with the price we showed next to the amount that actually reached your wallet." },
};

export default function Shell({ children }: { children: ReactNode }) {
  const path = usePathname() || "/";
  useEffect(() => {
    setUnit();
    const onResize = () => setUnit();
    addEventListener("resize", onResize);
    startLenis();
    if (!reducedMotion()) document.documentElement.classList.add("anim");
    return () => removeEventListener("resize", onResize);
  }, []);
  const meta = META[path] ?? META["/"];
  return (
    <div className="nw" data-page={path}>
      <Hero path={path} meta={meta} />
      <main key={path} className="pagein">{children}</main>
      <footer className="dp foot">
        <p><b>Please read.</b> Midrate is an information tool, not financial advice. You sign every swap from your own wallet and you are responsible for it; Midrate never holds your money. Prices move between the quote and the fill. Small stablecoins can lose their value against the currency they track, and issuers can freeze them. Risk labels and the fair rate are Midrate's own calculations. Rates and pool data: Data by <a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">Coingecko API</a>. Routes: Jupiter.</p>
      </footer>
      <nav className="mob-tabs" aria-label="Sections">
        <div className="tabs">
          {TABS.map(({ href, label, Icon }) => (
            <Link key={href} href={href} className={"tab" + (path === href ? " on" : "")} aria-current={path === href ? "page" : undefined}>
              {path === href ? <span className="tab-pill" /> : null}
              <Icon width={22} height={22} /><span>{label}</span>
            </Link>
          ))}
        </div>
      </nav>
      <WalletPicker />
    </div>
  );
}

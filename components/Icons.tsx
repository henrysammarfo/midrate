// Custom Midrate icon set: 1.6px strokes on a 24 grid, rounded joins, one "mid line" motif shared across the set.
import type { SVGProps } from "react";
type P = SVGProps<SVGSVGElement>;
const base = (p: P) => ({ width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true, ...p });
export const IconSwap = (p: P) => (<svg {...base(p)}><path d="M5 8.5h12.5L14 5" /><path d="M19 15.5H6.5L10 19" /><path d="M9.5 12h5" opacity=".55" /></svg>);
export const IconRates = (p: P) => (<svg {...base(p)}><path d="M4 19.5h16" /><path d="M4 12h16" strokeDasharray="1.5 2.5" /><path d="M5 16l4-5 3.5 2.5L19 6" /></svg>);
export const IconAlerts = (p: P) => (<svg {...base(p)}><path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 1.5H5z" /><path d="M10 20.5h4" /><path d="M9.5 11.5h5" opacity=".55" /></svg>);
export const IconHistory = (p: P) => (<svg {...base(p)}><path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3L4.5 9" /><path d="M4.5 4.5V9H9" /><path d="M12 8v4l2.5 2" /></svg>);
export const IconWallet = (p: P) => (<svg {...base(p)}><path d="M4.5 7.5a2.5 2.5 0 0 1 2.5-2.5h9.5v3" /><rect x="4.5" y="7.5" width="15" height="11.5" rx="3" /><circle cx="15.5" cy="13.2" r="1.2" fill="currentColor" stroke="none" /></svg>);
export const IconInfo = (p: P) => (<svg {...base(p)}><circle cx="12" cy="12" r="8" /><path d="M12 11v5M12 8v.01" /></svg>);
export const IconExternal = (p: P) => (<svg {...base(p)}><path d="M13.5 5H19v5.5M19 5l-8 8" /><path d="M17 14v3.5A1.5 1.5 0 0 1 15.5 19h-9A1.5 1.5 0 0 1 5 17.5v-9A1.5 1.5 0 0 1 6.5 7H10" /></svg>);
export const IconCheck = (p: P) => (<svg {...base(p)}><path d="M5 12.5l4.2 4.2L19 7" /></svg>);
export const IconClose = (p: P) => (<svg {...base(p)}><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" /></svg>);
export const IconTrash = (p: P) => (<svg {...base(p)}><path d="M5 7h14M10 4.5h4M7 7l.8 11a2 2 0 0 0 2 1.8h4.4a2 2 0 0 0 2-1.8L17 7" /></svg>);
export const IconLogout = (p: P) => (<svg {...base(p)}><path d="M14 5H7.5A2.5 2.5 0 0 0 5 7.5v9A2.5 2.5 0 0 0 7.5 19H14" /><path d="M11 12h9M17 9l3 3-3 3" /></svg>);
// Brand mark: a rounded frame with two rates meeting on one mid line.
export const Mark = (p: P) => (<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}><rect x="2.2" y="2.2" width="19.6" height="19.6" rx="5.6" /><path d="M6 15.5l4-4 3 2 5-6" /><path d="M6 12h12" opacity=".5" /></svg>);
export const ArrowGlyph = (p: P) => (<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}><path d="M5 12h13M13 6l6 6-6 6" /></svg>);
export const Chevron = (p: P) => (<svg viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true" {...p}><path d="M2 3.5l3 3 3-3" /></svg>);
// Three stacked slabs in butter, indigo and lilac (the Nightward headline icon).
export const Layers = (p: P) => {
  const top = (dy: number) => "37.5," + (44 + dy) + " 73," + (58 + dy) + " 37.5," + (72 + dy) + " 2," + (58 + dy);
  const slab = (dy: number, g: string, side: string) => (<g><polygon points={"2," + (58 + dy) + " 37.5," + (72 + dy) + " 37.5," + (77 + dy) + " 2," + (63 + dy)} fill={side} /><polygon points={"73," + (58 + dy) + " 37.5," + (72 + dy) + " 37.5," + (77 + dy) + " 73," + (63 + dy)} fill={side} opacity=".85" /><polygon points={top(dy)} fill={"url(#" + g + ")"} /></g>);
  return (<svg viewBox="0 0 75 80" aria-hidden="true" {...p}>
    <defs>
      <linearGradient id="lg-b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fbf3b8" /><stop offset="1" stopColor="#efdc84" /></linearGradient>
      <linearGradient id="lg-m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8c87ec" /><stop offset="1" stopColor="#6b66d4" /></linearGradient>
      <linearGradient id="lg-t" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#c4c1fb" /><stop offset="1" stopColor="#9e99f0" /></linearGradient>
    </defs>
    {slab(0, "lg-b", "#e2cd6c")}{slab(-16, "lg-m", "#5b56c2")}{slab(-36, "lg-t", "#8a85e6")}
  </svg>);
};

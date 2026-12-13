"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ArrowGlyph } from "./Icons";
import { ICON_POSTER, ICON_VIDEO, IconGL, LoopPair, fadeIn, isSmall, makeVideo, onFrame, reducedMotion, riseIn, slideIn, unit } from "@/lib/motion";

// Entrance choreography from the Nightward brief: once per panel, never replays.
export function usePanelEntrance(ref: React.RefObject<HTMLElement | null>, withCards: boolean) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reducedMotion()) { el.querySelectorAll(".tblock,.svc").forEach((n) => n.classList.add("in")); return; }
    let ran = false;
    const run = () => {
      ran = true;
      const small = isSmall();
      const t0 = withCards && !small ? 270 : 0;
      const title = el.querySelector(".tblock"), para = el.querySelector(".ppara"), link = el.querySelector(".plink");
      if (title) slideIn(title, t0);
      if (para) fadeIn(para, t0 + 330);
      if (link) fadeIn(link, t0 + 450);
      if (withCards && !small) el.querySelectorAll(".svc").forEach((c, i) => riseIn(c, [0, 333, 667][i] ?? 667));
    };
    const off = onFrame(() => {
      const small = isSmall();
      if (!ran && el.getBoundingClientRect().top < innerHeight * (small ? 0.6 : 0.25)) run();
      if (withCards && small) {
        el.querySelectorAll<HTMLElement>(".svc:not(.in)").forEach((c) => { if (c.getBoundingClientRect().top < innerHeight * 0.92) riseIn(c, 0, 1.2); });
        if (ran && !el.querySelector(".svc:not(.in)")) off();
      } else if (ran) off();
    });
    return off;
  }, []);
}

export function PanelHead({ title, para, link }: { title: string; para: ReactNode; link: { text: string; href: string } }) {
  const r = useRouter();
  return (
    <>
      <div className="tblock"><h2>{title}</h2></div>
      <hr className="hair" />
      <p className="ppara">{para}</p>
      <a className="plink" href={link.href} onClick={(e) => { e.preventDefault(); r.push(link.href); }}><span className="ac"><ArrowGlyph /></span>{link.text}</a>
    </>
  );
}

export type Mq = { k: string; label: string; value: string; unit?: string; sub?: string };
export function Marquee({ items }: { items: Mq[] }) {
  const track = useRef<HTMLDivElement>(null);
  const first = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const t = track.current, f = first.current;
    if (!t || !f || reducedMotion()) return;
    let x = 0;
    return onFrame((_n, dt) => {
      const set = f.offsetWidth + 23 * unit();
      if (!set) return;
      x += (90 * unit() * dt) / 1000;
      if (x >= set) x -= set;
      t.style.transform = "translate3d(" + -x + "px,0,0)";
    });
  }, [items.length]);
  const set = (aria: boolean, ref?: React.Ref<HTMLDivElement>) => (
    <div className="mset" ref={ref} aria-hidden={aria || undefined}>
      {items.map((m) => (
        <div className="mcard" key={m.k}>
          <span className="mlabel">{m.label}</span>
          <strong className="mval num">{m.value}{m.unit ? <small>{m.unit}</small> : null}</strong>
          {m.sub ? <span className="msub">{m.sub}</span> : null}
        </div>
      ))}
    </div>
  );
  if (!items.length) return <div className="marquee"><div className="mtrack"><div className="mset">{[0, 1, 2, 3].map((i) => <div className="mcard skel" key={i} />)}</div></div></div>;
  return <div className="marquee" role="group" aria-label="Live rates"><div className="mtrack" ref={track}>{set(false, first)}{set(true)}{set(true)}{set(true)}</div></div>;
}

const STEPS: { title: ReactNode; label: string; desc: string; x0: number; px: number; to: string }[] = [
  { title: "Find the best route", label: "Find the best route", desc: "We ask Jupiter for the best live route over Solana pools and measure it against a fair rate from Coingecko.", x0: 109, px: 7.79, to: "/swap" },
  { title: <>Size it before<br />you swap</>, label: "Size it before you swap", desc: "See how the cost grows from $100 to $20,000, whether splitting helps, and if the coin is holding its value.", x0: 690, px: 49.29, to: "/rates" },
  { title: "Sign it yourself", label: "Sign it yourself", desc: "Your wallet signs the swap. We never hold your money, then we show the quote next to what you really got.", x0: 1280, px: 91.43, to: "/history" },
];

function useIconLoops(host: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const canvases = [...el.querySelectorAll<HTMLCanvasElement>("canvas.icon")];
    const va = makeVideo(ICON_VIDEO, true), vb = makeVideo(ICON_VIDEO, true);
    document.body.append(va, vb);
    const pair = new LoopPair(va, vb);
    const gls: IconGL[] = [];
    try { canvases.forEach((c, i) => gls.push(new IconGL(c, STEPS[i].x0))); } catch { return () => { va.remove(); vb.remove(); }; }
    const draw = () => {
      pair.step();
      gls.forEach((g, i) => {
        const r = canvases[i].getBoundingClientRect();
        if (r.bottom < -50 || r.top > innerHeight + 50) return;
        if (g.draw(pair.active, pair.idle, pair.w)) canvases[i].classList.add("live");
      });
    };
    let off = () => {};
    if (reducedMotion()) { va.addEventListener("loadeddata", () => { va.currentTime = 0; setTimeout(draw, 200); }, { once: true }); }
    else { pair.start(); off = onFrame(draw); }
    return () => { off(); va.remove(); vb.remove(); };
  }, []);
}

export function StepsPanel() {
  const ref = useRef<HTMLElement>(null);
  const r = useRouter();
  usePanelEntrance(ref, true);
  useIconLoops(ref);
  const toggle = (e: React.MouseEvent<HTMLElement>) => {
    if (!matchMedia("(hover: none)").matches) return;
    const card = e.currentTarget;
    if (card.classList.contains("on") && (e.target as HTMLElement).closest("a")) return;
    e.preventDefault();
    ref.current?.querySelectorAll(".svc").forEach((c) => { if (c !== card) c.classList.remove("on"); });
    card.classList.toggle("on");
  };
  return (
    <section className="dp stepsp" ref={ref}>
      <PanelHead title="How does Midrate work?" para="Three steps, no middleman. A fair rate you can check, the real cost at your size, and a swap only your wallet can sign." link={{ text: "Check a swap", href: "/swap" }} />
      <div className="cards">
        {STEPS.map((s, i) => (
          <article key={i} className={"svc" + (i === 1 ? " two" : "")} tabIndex={0} aria-label={s.label} onClick={toggle}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { if ((e.target as HTMLElement).closest("a")) return; e.preventDefault(); (e.currentTarget as HTMLElement).classList.toggle("on"); } }}>
            <div className="face base">
              <span className="numtab">/0{i + 1}</span>
              <h3>{s.title}</h3>
              <a className="learn" href={s.to} onClick={(e) => { if (matchMedia("(hover: none)").matches && !(e.currentTarget.closest(".svc") as HTMLElement).classList.contains("on")) return; e.preventDefault(); r.push(s.to); }}><span className="lc"><ArrowGlyph /></span>Open</a>
            </div>
            <div className="face fill" aria-hidden="true">
              <span className="numtab">/0{i + 1}</span>
              <h3>{s.title}</h3>
              <p className="desc">{s.desc}</p>
              <a className="learn" href={s.to} tabIndex={-1} onClick={(e) => { e.preventDefault(); r.push(s.to); }}><span className="lc"><ArrowGlyph /></span>Open</a>
            </div>
            <canvas className="icon" aria-hidden="true" style={{ backgroundImage: "url(" + ICON_POSTER + ")", backgroundPosition: s.px + "% 49.85%" }} />
          </article>
        ))}
      </div>
    </section>
  );
}

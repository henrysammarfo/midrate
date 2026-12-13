"use client";
import { useEffect, useRef } from "react";
import Link from "next/link";
import { ArrowGlyph, Chevron, Layers, Mark, IconWallet, IconLogout } from "./Icons";
import { TABS } from "./Shell";
import { useAuth } from "./Providers";
import { HERO_POSTER, HERO_VIDEO, LoopPair, onFrame, paintHero, reducedMotion } from "@/lib/motion";
import { short } from "@/lib/client";
import { PAIRS } from "@/lib/pairs";

export interface HeroMeta { l1: string; l2: string; p: string; cta?: { text: string; to: string } }

// The Nightward hero (MotionSites), renamed Midrate: dark frame, pale stage with the looping video, notched tabs, nav pill, headline block.
export default function Hero({ path, meta }: { path: string; meta: HeroMeta }) {
  const a = useRef<HTMLVideoElement>(null);
  const b = useRef<HTMLVideoElement>(null);
  const { wallet, signIn, signOut, busy, loading } = useAuth();
  const compact = path !== "/";
  useEffect(() => {
    const va = a.current, vb = b.current;
    if (!va || !vb) return;
    const pair = new LoopPair(va, vb);
    paintHero(pair);
    if (reducedMotion()) return;
    pair.start();
    const off = onFrame(() => { pair.step(); paintHero(pair); });
    return () => { off(); va.pause(); vb.pause(); };
  }, []);
  return (
    <header className={"hero" + (compact ? " compact" : "")} id="top">
      <div className="stage">
        <div className="hv" aria-hidden="true">
          <video ref={a} muted playsInline preload="auto" crossOrigin="anonymous" src={HERO_VIDEO} poster={HERO_POSTER} />
          <video ref={b} muted playsInline preload="auto" crossOrigin="anonymous" src={HERO_VIDEO} style={{ opacity: 0 }} />
        </div>
        <div className="hcopy">
          <h1 aria-label={meta.l1 + " " + meta.l2}>
            <span className="l1">{meta.l1}</span>
            <span className="l2"><Layers className="lay" />{meta.l2}</span>
          </h1>
          {meta.cta ? <Link className="crow" href={meta.cta.to}><span className="ac"><ArrowGlyph /></span><span>{meta.cta.text}</span><i /></Link> : null}
          <hr className="hrule" />
          <p>{meta.p}</p>
        </div>
      </div>
      <i className="t t-logo" /><i className="t t-right" /><i className="t t-bl" />
      <i className="f f1" /><i className="f f2" /><i className="f f3" /><i className="f f4" /><i className="f f5" /><i className="f f6" />
      <Link className="logo" href="/" aria-label="Midrate home"><span className="lmark"><Mark /></span><span>MIDRATE</span></Link>
      <nav className="navpill" aria-label="Main">
        {TABS.map((t) => <Link key={t.href} href={t.href} aria-current={path === t.href ? "page" : undefined}>{t.label}</Link>)}
      </nav>
      <div className="rtab">
        <span className="pill pill-block"><i className="ldot" aria-hidden="true" />Solana mainnet data<Chevron className="chev" /></span>
        {wallet ? (
          <button type="button" className="pill pill-cta" onClick={() => signOut(false)} title="Sign out"><span className="ac"><IconLogout /></span>{short(wallet, 4)}</button>
        ) : (
          <button type="button" className="pill pill-cta" disabled={busy || loading} onClick={() => signIn()}><span className="ac"><IconWallet /></span>{busy ? "Check wallet…" : "Sign in"}</button>
        )}
      </div>
      <div className="netmode" role="group" aria-label="Currencies">
        <span className="nlabel">Into</span>
        {PAIRS.map((p) => <Link key={p.code} className="nbtn" href={"/swap?c=" + p.code} aria-label={p.currency}>{p.code.toUpperCase()}</Link>)}
      </div>
    </header>
  );
}

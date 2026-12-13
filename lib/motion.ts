"use client";
// Motion engine for the Nightward-derived design: one rAF loop, Lenis smooth
// scroll, the layout unit, the two-video seamless loop, and the measured
// entrance curves from the design brief (design/nightward-prompt.txt).
import Lenis from "lenis";

type Frame = (now: number, dt: number) => void;
const subs = new Set<Frame>();
let raf = 0;
let last = 0;
const tick = (now: number) => {
  raf = requestAnimationFrame(tick);
  const dt = Math.min(now - last, 100);
  last = now;
  subs.forEach((f) => f(now, dt));
};
export function onFrame(fn: Frame): () => void {
  subs.add(fn);
  if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
  return () => { subs.delete(fn); if (!subs.size) { cancelAnimationFrame(raf); raf = 0; } };
}

export const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
export const isSmall = () => document.documentElement.clientWidth <= 820;

/** --u: desktop = width/1440, 820px and below = min(width/390, 1.5px). */
export function setUnit(): number {
  const w = document.documentElement.clientWidth;
  const u = w > 820 ? w / 1440 : Math.min(w / 390, 1.5);
  document.documentElement.style.setProperty("--u", u + "px");
  return u;
}
export const unit = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--u")) || 1;

// ---- Lenis ---------------------------------------------------------------
let lenis: Lenis | undefined;
export function startLenis() {
  if (lenis || reducedMotion()) return;
  lenis = new Lenis({ lerp: 0.067, wheelMultiplier: 1, smoothWheel: true, prevent: (n) => n.matches("pre, textarea, select, [data-lenis-prevent]") });
  onFrame((now) => lenis?.raf(now));
}
export function scrollToEl(target: string | HTMLElement | number, offset = -10) {
  if (lenis) lenis.scrollTo(target as never, { offset });
  else if (typeof target === "number") scrollTo({ top: target });
  else { const el = typeof target === "string" ? document.querySelector<HTMLElement>(target) : target; el?.scrollIntoView({ block: "start" }); }
}
export function jumpTop() { if (lenis) lenis.scrollTo(0, { immediate: true }); scrollTo({ top: 0 }); }

// ---- Measured curves (design brief section 7) -----------------------------
function curve(steps: number[], from: (p: number) => string): Keyframe[] {
  const total = steps.reduce((a, b) => a + b, 0);
  let sum = 0;
  const pts = [0, ...steps.map((s) => (sum += s) / total)];
  return pts.map((p, i) => ({ transform: from(p), offset: i / (pts.length - 1) }));
}
const SLIDE = [13, 63, 69, 66, 57, 47, 40, 32, 26, 22, 17, 13, 10, 7, 5, 3, 1];
const RISE = [87, 71, 61, 51, 42, 34, 28, 21, 17, 13, 9, 6, 5, 2, 1];
export const slideFrames = (): Keyframe[] => curve(SLIDE, (p) => "translateX(calc(" + (-491 * (1 - p)).toFixed(2) + " * var(--u)))");
export const riseFrames = (k = 1): Keyframe[] => curve(RISE, (p) => "translateY(calc(" + (448 * k * (1 - p)).toFixed(2) + " * var(--u)))");
const LINEAR = { easing: "linear" } as const;
export function slideIn(el: Element, delay = 0) { el.classList.add("in"); return el.animate(slideFrames(), { duration: 530, delay, fill: "backwards", ...LINEAR }); }
export function fadeIn(el: Element, delay: number) { return el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 650, delay, fill: "both", ...LINEAR }); }
export function riseIn(el: Element, delay = 0, k = 1) { el.classList.add("in"); return el.animate(riseFrames(k), { duration: 550, delay, fill: "backwards", ...LINEAR }); }

// ---- Seamless two-video loop (design brief section 6) ----------------------
const clamp = (x: number) => Math.min(1, Math.max(0, x));
export class LoopPair {
  static E = 4.0; static X = 0.2; static RATE = 1.04;
  active: HTMLVideoElement; idle: HTMLVideoElement; w = 0; fading = false; first = true;
  constructor(a: HTMLVideoElement, b: HTMLVideoElement) {
    this.active = a; this.idle = b;
    for (const v of [a, b]) {
      v.playbackRate = LoopPair.RATE;
      v.addEventListener("loadedmetadata", () => { v.playbackRate = LoopPair.RATE; });
    }
  }
  start() { this.active.currentTime = 0; this.idle.currentTime = 0; this.active.play().catch(() => {}); }
  step() {
    const A = this.active, B = this.idle;
    if (!this.fading) {
      if (A.paused && !A.ended) A.play().catch(() => {});
      if (A.currentTime >= LoopPair.E || A.ended) { B.currentTime = 0; B.play().catch(() => {}); this.fading = true; }
    } else {
      const bt = B.currentTime;
      this.w = clamp(bt / LoopPair.X);
      if (bt >= LoopPair.X || A.ended) { A.pause(); A.currentTime = 0; this.active = B; this.idle = A; this.w = 0; this.fading = false; this.first = false; }
    }
  }
  /** Deterministic hook for recordings: p is media seconds. */
  seekPhase(p: number) {
    const ph = p % LoopPair.E;
    this.fading = false; this.w = 0;
    if (!this.first && ph < LoopPair.X) { this.active.currentTime = LoopPair.E + ph; this.idle.currentTime = ph; this.w = ph / LoopPair.X; }
    else this.active.currentTime = ph;
    this.active.pause(); this.idle.pause();
  }
}
export function paintHero(p: LoopPair) {
  p.active.style.opacity = "1"; p.active.style.zIndex = "1";
  p.idle.style.zIndex = "2"; p.idle.style.opacity = String(p.w);
}

export const HERO_VIDEO = "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261205_061330_6f7ef758-7bc7-48b9-a65e-31c47deb6927.mp4";
export const HERO_POSTER = "https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261205_061154_818fb339-eea3-4c90-abc3-5274eb8ef6c2.png&w=1080&q=85";
export const ICON_VIDEO = "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261205_061337_fd48b3f8-6b0c-40d8-91f0-27bb47dada0f.mp4";
export const ICON_POSTER = "https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261205_061158_b9af0310-4271-49f3-9dbf-bd3b6c4adfad.png&w=1600&q=85";

export function makeVideo(src: string, hidden = false): HTMLVideoElement {
  const v = document.createElement("video");
  v.muted = true; v.playsInline = true; v.preload = "auto"; v.crossOrigin = "anonymous";
  v.setAttribute("muted", ""); v.setAttribute("playsinline", ""); v.setAttribute("aria-hidden", "true"); v.tabIndex = -1;
  v.src = src;
  if (hidden) Object.assign(v.style, { position: "fixed", left: "0", top: "0", width: "2px", height: "2px", opacity: ".01", pointerEvents: "none" });
  return v;
}

// ---- WebGL icon canvas: difference-matted video crop (brief section 6) ------
const VS = "attribute vec2 p;varying vec2 uv;void main(){uv=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}";
const FS = "precision mediump float;varying vec2 uv;uniform sampler2D a,b;uniform vec4 crop;uniform float w;"
  + "void main(){vec2 t=crop.xy+uv*crop.zw;vec3 c=mix(texture2D(a,t).rgb,texture2D(b,t).rgb,w);vec3 bg=vec3(.059,.045,.118);"
  + "float al=smoothstep(.03,.15,distance(c,bg));vec3 f=clamp((c-bg*(1.-al))/max(al,.001),0.,1.);gl_FragColor=vec4(f*al,al);}";

export class IconGL {
  gl: WebGLRenderingContext; prog: WebGLProgram; tex: WebGLTexture[] = [];
  constructor(public canvas: HTMLCanvasElement, public x0: number) {
    const gl = canvas.getContext("webgl", { premultipliedAlpha: true, alpha: true });
    if (!gl) throw new Error("no webgl");
    this.gl = gl;
    const sh = (t: number, s: string) => { const o = gl.createShader(t)!; gl.shaderSource(o, s); gl.compileShader(o); return o; };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
    this.prog = prog; gl.useProgram(prog);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    for (let i = 0; i < 2; i++) {
      const t = gl.createTexture()!; gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      this.tex.push(t);
    }
    gl.uniform1i(gl.getUniformLocation(prog, "a"), 0); gl.uniform1i(gl.getUniformLocation(prog, "b"), 1);
    gl.uniform4f(gl.getUniformLocation(prog, "crop"), x0 / 1920, 282 / 1080, 520 / 1920, 520 / 1080);
  }
  draw(active: HTMLVideoElement, idle: HTMLVideoElement, w: number): boolean {
    const { gl, canvas } = this;
    if (active.readyState < 2) return false;
    const s = Math.min(window.devicePixelRatio || 1, 2);
    const px = Math.max(2, Math.round(canvas.clientWidth * s));
    if (canvas.width !== px) { canvas.width = px; canvas.height = px; }
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex[0]);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, active);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.tex[1]);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, w > 0 && idle.readyState >= 2 ? idle : active);
    gl.uniform1f(gl.getUniformLocation(this.prog, "w"), w);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return true;
  }
}

import { S as v } from "./index.CFpC6n-h.js";
import { g as i } from "./setup.ehf6vWB0.js";
const m = { yPercent: 102, staggerEach: 0.07, duration: 1.7, ease: "power3.out", gapBetweenBlocks: 0.2 };
function B(e = {}) {
  const t = typeof e.scale == "number" ? e.scale : 1;
  return {
    scale: t,
    yPercent: typeof e.yPercent == "number" ? e.yPercent : m.yPercent,
    staggerEach: (typeof e.staggerEach == "number" ? e.staggerEach : m.staggerEach) * t,
    duration: (typeof e.duration == "number" ? e.duration : m.duration) * t,
    ease: e.ease ?? m.ease,
    gapBetweenBlocks: (typeof e.gapBetweenBlocks == "number" ? e.gapBetweenBlocks : m.gapBetweenBlocks) * t,
    parallelBlocks: e.parallelBlocks === !0,
    revertOnComplete: e.revertOnComplete !== !1,
    splitCollector: e.splitCollector,
  };
}
function E(e) {
  for (const t of e) {
    const n = document.createElement("span");
    ((n.style.display = "block"), (n.style.overflow = "hidden"), (n.style.width = "100%"), (n.style.contain = "paint"));
    const r = t.parentElement;
    r && (r.insertBefore(n, t), n.appendChild(t));
  }
}
function P(e, t) {
  return e.map((n) => {
    const r = [...n.querySelectorAll("[data-line]")].filter((s) => s.getClientRects().length > 0);
    if (r.length > 0) return { lines: r, split: null };
    const l = new v(n, { types: "lines" });
    t?.push(l);
    const c = (l.lines ?? []).filter(Boolean);
    return (E(c), { lines: c, split: l });
  });
}
function R(e) {
  const t = [...e.querySelectorAll("[data-line]")].filter((n) => n.getClientRects().length > 0);
  return t.length > 0 ? t : [...e.querySelectorAll(".line")].filter((n) => n.getClientRects().length > 0);
}
function k(e, t) {
  if (!t) return;
  const n = t.findIndex((r) => {
    const l = r.lines?.[0];
    return l !== void 0 && e.contains(l);
  });
  n < 0 || (t[n].revert(), t.splice(n, 1));
}
function T(e, t = {}) {
  const n = B(t),
    {
      yPercent: r,
      staggerEach: l,
      duration: c,
      ease: s,
      gapBetweenBlocks: o,
      parallelBlocks: d,
      revertOnComplete: g,
      splitCollector: u,
    } = n,
    a = i.timeline(),
    f = P(e, u);
  a.set(e, { opacity: 1 }, 0);
  let p = 0;
  return (
    f.forEach((w) => {
      const { lines: y, split: C } = w;
      if (y.length === 0) return;
      const h = i.timeline({
        onComplete: () => {
          (i.set(y, { clearProps: "willChange" }), g && C?.revert());
        },
      });
      (h.set(y, { willChange: "transform", force3D: !0 }, 0),
        h.fromTo(
          y,
          { yPercent: r, opacity: 1, force3D: !0 },
          { yPercent: 0, opacity: 1, duration: c, ease: s, stagger: l, force3D: !0, immediateRender: !0 },
          0,
        ),
        a.add(h, d ? 0 : p),
        d || (p = `+=${o}`));
    }),
    a
  );
}
function A(e, t = {}) {
  const {
      yPercent: n,
      staggerEach: r,
      duration: l,
      ease: c,
      gapBetweenBlocks: s,
      parallelBlocks: o,
      splitCollector: d,
    } = B(t),
    g = i.timeline();
  let u = 0;
  return (
    e.forEach((a) => {
      const f = R(a);
      if (f.length === 0) {
        (g.to(a, { opacity: 0, duration: l, ease: c, force3D: !0 }, o ? 0 : u), o || (u = `+=${s}`));
        return;
      }
      const p = i.timeline({
        onComplete: () => {
          (i.set(f, { clearProps: "willChange,transform" }), i.set(a, { opacity: 0 }), k(a, d));
        },
      });
      (p.set(f, { willChange: "transform", force3D: !0 }, 0),
        p.fromTo(
          f,
          { yPercent: 0, opacity: 1, force3D: !0 },
          {
            yPercent: n,
            opacity: 1,
            duration: l,
            ease: c,
            stagger: { each: r, from: "end" },
            force3D: !0,
            immediateRender: !1,
          },
          0,
        ),
        g.add(p, o ? 0 : u),
        o || (u = `+=${s}`));
    }),
    g
  );
}
export { T as a, A as c, m as l };

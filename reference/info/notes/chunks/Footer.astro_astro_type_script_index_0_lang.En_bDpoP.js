import { g as f, S as v } from "./setup.ehf6vWB0.js";
import { s as x } from "./safeRefresh.B6s9ntyA.js";
import { S as D } from "./index.CFpC6n-h.js";
import { a as k } from "./loadingLineRevealMotion.BK1HFXxq.js";
import { a as y, l as L } from "./loadingTextMotion.CqQT0suC.js";
import { p as M } from "./motion.C0Ky0Fmd.js";
import { g as q } from "./horizontalScrollContainer.CTQOhTfX.js";
import { a as A, i as E } from "./initLinkUnderline.DiQWWF0g.js";
import { w as F } from "./loadingIntroGate.BVGlbxOq.js";
function R(i) {
  const e = i.querySelector("[data-char-line-heading]"),
    c = i.querySelector("[data-reveal-line]");
  if (!e || !c) return () => {};
  if (M())
    return (
      f.set(e, { opacity: 1, clearProps: "opacity" }),
      e.removeAttribute("aria-hidden"),
      f.set(c, { opacity: 1, clearProps: "opacity" }),
      () => {}
    );
  const a = k(),
    p = [],
    g = [],
    w = [...e.querySelectorAll("[data-name-line-text]")],
    s = [];
  for (const t of w) {
    const o = new D(t, { types: "words" });
    p.push(o);
    for (const r of o.words ?? [])
      r.textContent !==
        `
` &&
        r.textContent !== "" &&
        s.push(r);
  }
  const l = [...c.querySelectorAll("[data-line]")],
    h = (t, o) => {
      let r = !1;
      const C = v.create({
        ...t,
        trigger: e,
        once: !0,
        onEnter: () => {
          if (r) return;
          r = !0;
          const n = f.timeline({
            onComplete: () => {
              (e.removeAttribute("aria-hidden"),
                s.length > 0 && f.set(s, { clearProps: "willChange" }),
                l.length > 0 && f.set(l, { clearProps: "willChange" }));
            },
          });
          if ((n.set(e, { opacity: 1 }, 0), s.length > 0)) {
            const { yPercent: m, transformOrigin: d, duration: S, stagger: P, ease: T } = y;
            (n.set(s, { willChange: "transform", force3D: !0 }, 0),
              n.fromTo(
                s,
                { yPercent: m, opacity: 1, transformOrigin: d, force3D: !0 },
                { yPercent: 0, opacity: 1, transformOrigin: d, duration: S * a, ease: T, force3D: !0, stagger: P * a },
                0,
              ));
          }
          if (
            (n.set(c, { opacity: 1 }, `>-=${0.8 + (y.stagger - L.stagger) * a * Math.max(0, s.length - 1)}`),
            l.length > 0)
          ) {
            n.set(l, { willChange: "transform", force3D: !0 }, "<");
            const m = l[0],
              d = l[1];
            (m &&
              n.fromTo(
                m,
                { yPercent: 102, opacity: 1, force3D: !0 },
                { yPercent: 0, opacity: 1, duration: 1 * a, ease: "power3.out", force3D: !0 },
                "<",
              ),
              d &&
                n.fromTo(
                  d,
                  { yPercent: 102, opacity: 1, force3D: !0 },
                  { yPercent: 0, opacity: 1, duration: 1 * a, ease: "power3.out", force3D: !0 },
                  "<0.12",
                ));
          }
          g.push(n);
        },
      });
      o.push(C);
    },
    u = f.matchMedia();
  return (
    u.add("(min-width: 768px)", () => {
      const t = [],
        o = q();
      return (
        h({ containerAnimation: o, start: "left 60%" }, t),
        () => {
          for (const r of t) r.kill();
        }
      );
    }),
    u.add("(max-width: 767px)", () => {
      const t = [];
      return (
        h({ start: "top 70%" }, t),
        () => {
          for (const o of t) o.kill();
        }
      );
    }),
    () => {
      u.revert();
      for (const t of g) t.kill();
      for (const t of p) t.revert();
      p.length = 0;
    }
  );
}
F(() => {
  const i = document.querySelector("[data-section='home-footer']");
  if (!(i instanceof HTMLElement)) return;
  const e = R(i),
    c = A(i),
    a = E(i);
  (x(),
    window.addEventListener(
      "pagehide",
      (p) => {
        p.persisted || (e(), c(), a());
      },
      { once: !0 },
    ));
});

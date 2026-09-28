import { i as ce } from "./initHorizontalScroll.LNLCK81L.js";
import { S as de } from "./index.CFpC6n-h.js";
import { p as ie, i as K } from "./initScrollImageReveals.u9E5zVAx.js";
import { g as ee } from "./horizontalScrollContainer.CTQOhTfX.js";
import { i as ue } from "./initScrollLineReveals.rjpb3OL8.js";
import { a as j, l as _ } from "./lineReveal.H_AATCsH.js";
import { b as fe, a as ae, c as me } from "./loadingLineRevealMotion.BK1HFXxq.js";
import { a as k, l as pe } from "./loadingTextMotion.CqQT0suC.js";
import { s as G } from "./safeRefresh.B6s9ntyA.js";
import { g as r, S as z } from "./setup.ehf6vWB0.js";
import { p as N } from "./motion.C0Ky0Fmd.js";
import { a as ve } from "./initLinkUnderline.DiQWWF0g.js";
import { c as ge } from "./lenis.UMZrGmQz.js";
function ye(o) {
  const n = o.querySelector("[data-lifestyle-lead]"),
    p = o.querySelector("[data-lifestyle-preview]"),
    s = o.querySelector("[data-lifestyle-placeholder]"),
    i = [...o.querySelectorAll("[data-lifestyle-image]")],
    y = () => [...o.querySelectorAll("[data-lifestyle-interest-index]")];
  if (!(n instanceof HTMLElement) || !(p instanceof HTMLElement) || i.length === 0 || y().length === 0) return () => {};
  if (N()) return (s?.style.setProperty("opacity", "1"), r.set(i, { autoAlpha: 0, clearProps: "all" }), () => {});
  let f = null,
    c = 0,
    h = 0;
  const S = 0,
    w = 0.45,
    d = "power3.out",
    E = (e) => i.find((t) => t.dataset.lifestyleImage === e),
    q = (e) => {
      (r.killTweensOf(e), r.set(e, { autoAlpha: 0, scale: S, zIndex: 0 }));
    };
  r.set(i, { autoAlpha: 0, scale: S, zIndex: 0 });
  const x = (e = !1) => {
      ((h += 1), (f = null), (c = 0));
      const t = i.filter((m) => Number(r.getProperty(m, "autoAlpha")) === 1);
      if (e || t.length === 0) {
        s?.style.setProperty("opacity", "1");
        for (const m of i) q(m);
        return;
      }
      const l = h;
      (s?.style.setProperty("opacity", "1"),
        t.forEach((m) => {
          (r.killTweensOf(m),
            r.to(m, {
              scale: S,
              duration: w,
              ease: d,
              overwrite: "auto",
              onComplete: () => {
                l === h && q(m);
              },
            }));
        }));
    },
    B = (e) => {
      if (!window.matchMedia("(min-width: 768px)").matches) return;
      const t = E(e);
      if (!(t instanceof HTMLElement)) return;
      const l = r.getProperty(t, "scale");
      if (f === e && l >= 0.999 && r.getProperty(t, "autoAlpha") === 1) return;
      (s?.style.setProperty("opacity", "0"), (c += 1), (h += 1));
      const m = h;
      f = e;
      for (const g of i)
        g !== t &&
          r.getProperty(g, "autoAlpha") === 1 &&
          (r.killTweensOf(g), r.set(g, { scale: 1, autoAlpha: 1, zIndex: c }), (c += 1));
      (r.killTweensOf(t),
        r.set(t, { autoAlpha: 1, scale: S, zIndex: c }),
        r.to(t, {
          scale: 1,
          duration: w,
          ease: d,
          overwrite: "auto",
          onComplete: () => {
            if (m === h) {
              for (const g of i) {
                if (g.dataset.lifestyleImage === e) {
                  r.set(g, { scale: 1, autoAlpha: 1, zIndex: 1 });
                  continue;
                }
                q(g);
              }
              c = 1;
            }
          },
        }));
    },
    b = [],
    P = window.matchMedia("(min-width: 768px)");
  let I = 0,
    R = 0,
    X = !1,
    L = null,
    C;
  const M = () => {
      C !== void 0 && (window.clearTimeout(C), (C = void 0));
    },
    F = (e) => {
      (M(), B(e));
    },
    U = () => {
      (M(), x());
    },
    O = () => {
      (M(),
        (C = window.setTimeout(() => {
          ((C = void 0), L === null && x());
        }, 240)));
    },
    A = (e) => {
      if (!(e instanceof Element)) return null;
      const t = e.closest("[data-lifestyle-interest-index]");
      return t instanceof HTMLElement && n.contains(t) ? t : null;
    },
    a = () => {
      if (!P.matches) return null;
      const e = o.querySelector("[data-lifestyle-interest-index]:focus-within");
      if (e) return e;
      if (X) {
        const t = y();
        for (let l = t.length - 1; l >= 0; l--) {
          const m = t[l],
            g = m.getBoundingClientRect();
          if (I >= g.left && I <= g.right && R >= g.top && R <= g.bottom) return m;
        }
        for (const l of document.elementsFromPoint(I, R)) {
          const m = l.closest("[data-lifestyle-interest-index]");
          if (m instanceof HTMLElement && o.contains(m)) return m;
        }
      }
      return o.querySelector("[data-lifestyle-interest-index]:hover");
    },
    T = () => {
      if (!P.matches) return;
      const t = a()?.dataset.lifestyleInterestIndex ?? null;
      if (t === L) return;
      const l = L;
      ((L = t), t ? F(t) : l !== null && O());
    },
    H = () => {
      (M(), L !== null && ((L = null), U()));
    };
  let v = !1;
  const u = () => {
      v ||
        ((v = !0),
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            ((v = !1), T());
          });
        }));
    },
    Z = () => {
      P.matches && u();
    },
    D = (e) => {
      if (e.pointerType === "touch" || ((I = e.clientX), (R = e.clientY), (X = !0), !P.matches)) return;
      const t = e.target;
      t instanceof Node && o.contains(t) && u();
    },
    W = (e) => {
      const t = A(e.target);
      if (!t) {
        u();
        return;
      }
      const l = t.dataset.lifestyleInterestIndex;
      l && ((L = l), F(l));
    },
    $ = (e) => {
      A(e.target) && (A(e.relatedTarget) || u());
    },
    Y = (e) => {
      const t = e.relatedTarget;
      (t instanceof Node && n.contains(t)) || u();
    },
    te = (e) => {
      const t = A(e.target);
      if (!t) return;
      const l = t.dataset.lifestyleInterestIndex;
      l && ((L = l), F(l));
    },
    ne = (e) => {
      A(e.target) && (A(e.relatedTarget) || u());
    };
  (x(!0),
    document.addEventListener("pointermove", D, { passive: !0 }),
    document.addEventListener("pointerdown", D, { passive: !0 }),
    o.addEventListener("pointerenter", u),
    z.addEventListener("scrollEnd", Z),
    n.addEventListener("pointerover", W),
    n.addEventListener("pointerout", $),
    n.addEventListener("pointerleave", Y),
    n.addEventListener("focusin", te),
    n.addEventListener("focusout", ne));
  const le = y();
  for (const e of le) {
    const t = e.dataset.lifestyleInterestIndex;
    if (!t) continue;
    const l = () => {
        ((L = t), F(t));
      },
      m = (J) => {
        const V = J.relatedTarget;
        (V instanceof Node && n.contains(V)) || u();
      },
      g = () => {
        ((L = t), F(t));
      },
      oe = (J) => {
        const V = J.relatedTarget;
        (V instanceof Element && n.contains(V.closest("[data-lifestyle-interest-index]"))) || u();
      };
    (e.addEventListener("pointerenter", l),
      e.addEventListener("pointerleave", m),
      e.addEventListener("focusin", g),
      e.addEventListener("focusout", oe),
      b.push(() => {
        (e.removeEventListener("pointerenter", l),
          e.removeEventListener("pointerleave", m),
          e.removeEventListener("focusin", g),
          e.removeEventListener("focusout", oe));
      }));
  }
  const re = r.matchMedia();
  return (
    re.add("(min-width: 768px)", () => {
      const e = ee();
      if (!e) return () => {};
      const t = z.create({
        trigger: o,
        containerAnimation: e,
        start: "left 100%",
        end: "right 0%",
        onUpdate: u,
        onEnter: u,
        onEnterBack: u,
        onLeave: H,
        onLeaveBack: H,
      });
      return () => t.kill();
    }),
    () => {
      (document.removeEventListener("pointermove", D),
        document.removeEventListener("pointerdown", D),
        o.removeEventListener("pointerenter", u),
        z.removeEventListener("scrollEnd", Z),
        n.removeEventListener("pointerover", W),
        n.removeEventListener("pointerout", $),
        n.removeEventListener("pointerleave", Y),
        n.removeEventListener("focusin", te),
        n.removeEventListener("focusout", ne));
      for (const e of b) e();
      (re.revert(), M(), x(!0));
    }
  );
}
function se(o) {
  const n = o.querySelector("[data-career-table]"),
    p = [...o.querySelectorAll("[data-career-table] [data-line]")],
    s = [...o.querySelectorAll("[data-career-line]")];
  if (!(n instanceof HTMLElement) || p.length === 0) return () => {};
  if (N())
    return (
      r.set(n, { opacity: 1, clearProps: "opacity" }),
      r.set(p, { yPercent: 0, clearProps: "transform" }),
      r.set(s, { scaleX: 1, clearProps: "transform" }),
      () => {}
    );
  for (const c of s) r.set(c, { scaleX: 0 });
  let i = null;
  const y = (c = {}) =>
      z.create({
        trigger: n,
        once: !0,
        ...c,
        onEnter: () => {
          const w = j([n], { duration: _.duration * 0.6, staggerEach: 0.1 });
          if (((i = r.timeline()), i.add(w), s.length > 0)) {
            const d = Math.max(0, w.duration() - 0.1 * Math.max(0, p.length - 1));
            i.to(
              s,
              {
                scaleX: 1,
                duration: (E, q) => {
                  const x = q.closest("[data-career-row]"),
                    b = (x ? [...x.querySelectorAll("[data-line]")] : []).at(-1),
                    P = b ? p.indexOf(b) : E,
                    I = d + Math.max(0, P) * 0.1,
                    R = E * 0.1;
                  return Math.max(0, I - R);
                },
                ease: "power3.out",
                stagger: 0.1,
                overwrite: "auto",
              },
              0,
            );
          }
        },
      }),
    f = r.matchMedia();
  return (
    f.add("(min-width: 768px)", () => {
      const c = y({ containerAnimation: ee(), start: "left 50%" });
      return () => c?.kill();
    }),
    f.add("(max-width: 767px)", () => {
      const c = y({ start: "top 85%" });
      return () => c?.kill();
    }),
    () => {
      (f.revert(), i?.kill());
    }
  );
}
function he(o) {
  const n = o.querySelector("[data-lifestyle-lead]"),
    p = o.querySelector("[data-lifestyle-footer-left]"),
    s = o.querySelector("[data-lifestyle-footer-right]"),
    i = [n, p, s].filter(Boolean);
  if (i.length === 0) return () => {};
  if (N()) return (r.set(i, { opacity: 1, clearProps: "opacity" }), () => {});
  const y = [];
  let f = null,
    c = !1;
  const h = () => {
      if (!c) {
        ((c = !0), (f = r.timeline()));
        for (let d = 0; d < i.length; d++) {
          const E = j([i[d]], { ...me(i[d]), revertOnComplete: i[d] !== n, splitCollector: y });
          f.add(E, d === 0 ? 0 : "<+=0.4");
        }
      }
    },
    S = r.matchMedia(),
    w = n ?? p ?? o;
  return (
    S.add("(min-width: 768px)", () => {
      const d = z.create({ trigger: w, containerAnimation: ee(), start: "left 80%", once: !0, onEnter: h });
      return (G(), d.isActive && h(), () => d.kill());
    }),
    S.add("(max-width: 767px)", () => {
      const d = z.create({ trigger: w, start: "top 85%", once: !0, onEnter: h });
      return (G(), d.isActive && h(), () => d.kill());
    }),
    () => {
      (S.revert(), f?.kill());
      for (const d of y) d.revert();
      y.length = 0;
    }
  );
}
function Le(o) {
  const n = o.getBoundingClientRect(),
    p = window.innerHeight || document.documentElement.clientHeight;
  return n.top < p && n.bottom > 0;
}
function Se(o) {
  const n = o.querySelector("[data-horizontal-track]");
  if (!n) return () => {};
  const p = n.querySelector("[data-section='about-hero']");
  if (!p) return () => {};
  const s = p.querySelector("[data-name-heading]"),
    i = [...p.querySelectorAll("[data-reveal-line]")],
    y = [];
  let f;
  i.length > 0 && N() && r.set(i, { opacity: 1, clearProps: "opacity" });
  const c = [],
    h = [];
  let S = !1;
  const w = () => {
      if (!S) {
        S = !0;
        for (const a of h.splice(0)) a();
      }
    },
    d = (a) => {
      if (S) {
        a();
        return;
      }
      h.push(a);
    };
  if (s && !N()) {
    const a = [...s.querySelectorAll("[data-name-line-text]")],
      T = [];
    for (const H of a) {
      const v = new de(H, { types: "words" });
      c.push(v);
      for (const u of v.words ?? [])
        u.textContent !==
          `
` &&
          u.textContent !== "" &&
          T.push(u);
    }
    if ((r.set(s, { opacity: 1 }), T.length > 0)) {
      const v = 0.4 * ae(),
        u = _.duration * ae();
      if (
        ((f = r.timeline({ paused: !0 })),
        f.fromTo(
          T,
          { yPercent: k.yPercent, opacity: 1, transformOrigin: k.transformOrigin, force3D: !1 },
          {
            yPercent: 0,
            opacity: 1,
            transformOrigin: k.transformOrigin,
            duration: k.duration,
            ease: k.ease,
            force3D: !1,
            stagger: k.stagger,
            onComplete: () => {
              (s.removeAttribute("aria-hidden"), r.set(T, { clearProps: "transform,transformOrigin" }));
            },
          },
          0.2,
        ),
        i.length > 0)
      ) {
        const W = { ...fe(), splitCollector: y, revertOnComplete: !1 },
          $ = i[0],
          Y = i[1];
        (f.add(j([$], W), `>-=${u - v + 0.2 + (k.stagger - pe.stagger) * Math.max(0, T.length - 1)}`),
          Y && f.add(j([Y], { ...W, duration: _.duration * 0.7, staggerEach: 0.12 }), "<"));
      }
      const Z = 0.6,
        D = 0.2 + k.duration + k.stagger * Math.max(0, T.length - 1);
      (f.call(w, [], Math.max(0, D - Z)), f.play(0));
    } else (s.removeAttribute("aria-hidden"), w());
  } else (s && (r.set(s, { opacity: 1, clearProps: "opacity" }), s.removeAttribute("aria-hidden")), w());
  const E = p.querySelector("[data-reveal-image-shell]"),
    q = E?.querySelector("[data-reveal-image-overlay]"),
    x = E?.querySelector("[data-reveal-image]"),
    B = [
      n.querySelector("[data-section='about-introduce-philosophy']"),
      n.querySelector("[data-section='about-career']"),
    ].filter(Boolean);
  let b = () => {},
    P = () => {},
    I = () => {},
    R = () => {},
    X = () => {},
    L = () => {};
  const C = { horizontalStart: "left 60%", start: "top 75%" },
    M = n.querySelector("[data-section='about-lifestyle']");
  M && ((R = ye(M)), (X = ve(M)));
  const F = () => {
    (b(), P(), I(), L());
    const a = n.querySelector("[data-section='about-lifestyle']");
    if (N()) {
      for (const u of B) r.set(u.querySelectorAll("[data-reveal-line]"), { opacity: 1, clearProps: "opacity" });
      a && r.set(a.querySelectorAll("[data-reveal-line]"), { opacity: 1, clearProps: "opacity" });
      const v = n.querySelector("[data-section='about-career']");
      (v && (P = se(v)), a && (I = K(a, C)));
      return;
    }
    const T = B.map((v) => ue(v, v.matches("[data-section='about-introduce-philosophy']") ? { scale: 0.7 } : {}));
    b = () => {
      for (const v of T) v();
    };
    const H = n.querySelector("[data-section='about-career']");
    (H && (P = se(H)), a && ((I = K(a, C)), (L = he(a))), G());
  };
  document.fonts.ready.then(() => {
    requestAnimationFrame(F);
  });
  const U = r.matchMedia();
  let O,
    A = () => {};
  return (
    q &&
      x &&
      (U.add(
        "(min-width: 768px)",
        () => (
          (O = ie(q, x)),
          () => {
            (O?.kill(), (O = void 0));
          }
        ),
      ),
      U.add("(max-width: 767px)", () => {
        let a = !0;
        return (
          d(() => {
            if (a) {
              if (E && Le(E)) {
                O = ie(q, x);
                return;
              }
              ((A = K(p)), G());
            }
          }),
          () => {
            ((a = !1), O?.kill(), (O = void 0), A(), (A = () => {}));
          }
        );
      })),
    () => {
      f?.kill();
      for (const a of y) a.revert();
      (U.revert(), A(), b(), P(), I(), R(), X(), L());
      for (const a of c) a.revert();
      c.length = 0;
    }
  );
}
const Q = document.querySelector("[data-horizontal-story]");
if (Q) {
  let o = null;
  const n = () => {
    (o?.destroy(), (o = null));
  };
  (n(), (o = ge()));
  const s = ce(Q),
    i = Se(Q);
  window.addEventListener(
    "pagehide",
    (y) => {
      y.persisted || (s(), i(), n());
    },
    { once: !0 },
  );
}

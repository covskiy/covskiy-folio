import { g as Z } from "./horizontalScrollContainer.CTQOhTfX.js";
import { s as re } from "./safeRefresh.B6s9ntyA.js";
import { a as ne } from "./lineReveal.H_AATCsH.js";
import { g as o, S as L } from "./setup.ehf6vWB0.js";
import { i as oe } from "./initLinkUnderline.DiQWWF0g.js";
import { i as ie } from "./initScrollLineReveals.rjpb3OL8.js";
import { w as ae } from "./loadingIntroGate.BVGlbxOq.js";
ae(() => {
  const i = document.querySelector("[data-section='home-work']");
  if (!(i instanceof HTMLElement)) return;
  const M = i.querySelector("[data-work-label]"),
    j = M ? ie(M, { parallelBlocks: !0, gapBetweenBlocks: 0 }) : () => {},
    G = oe(i),
    l = i.querySelector("[data-work-list]"),
    J = [...i.querySelectorAll("[data-work-list] [data-line]")],
    C = [...i.querySelectorAll("[data-work-line]")],
    X = [...i.querySelectorAll("[data-work-item-text-wrap]")],
    b = [...i.querySelectorAll("[data-work-item-arrow]")],
    d = [...i.querySelectorAll("[data-work-hover-line]")],
    K = i.querySelector("[data-work-preview]"),
    g = i.querySelector("[data-work-placeholder]"),
    u = [...i.querySelectorAll("[data-work-image]")],
    k = [...i.querySelectorAll("[data-work-item-index]")];
  let m = null,
    S = null,
    p = 0,
    v = 0;
  const w = 0,
    z = 0.45,
    B = "power3.out",
    Q = (e) => u.find((t) => t.dataset.workImage === e),
    I = (e) => {
      (o.killTweensOf(e), o.set(e, { autoAlpha: 0, scale: w, zIndex: 0 }));
    };
  o.set(u, { autoAlpha: 0, scale: w, zIndex: 0 });
  const F = (e = !1) => {
      ((v += 1), (S = null), (p = 0));
      const t = u.filter((n) => Number(o.getProperty(n, "autoAlpha")) === 1);
      if (e || t.length === 0) {
        (g?.style.setProperty("opacity", "1"), u.forEach((n) => I(n)));
        return;
      }
      const r = v;
      (g?.style.setProperty("opacity", "1"),
        t.forEach((n) => {
          (o.killTweensOf(n),
            o.to(n, {
              scale: w,
              duration: z,
              ease: B,
              overwrite: "auto",
              onComplete: () => {
                r === v && I(n);
              },
            }));
        }));
    },
    V = (e) => {
      if (!(K instanceof HTMLElement) || !window.matchMedia("(min-width: 768px)").matches) return;
      const t = Q(e);
      if (!(t instanceof HTMLElement)) return;
      const r = o.getProperty(t, "scale");
      if (S === e && r >= 0.999 && o.getProperty(t, "autoAlpha") === 1) return;
      (g?.style.setProperty("opacity", "0"), (p += 1));
      const n = (v += 1);
      ((S = e),
        u.forEach((a) => {
          a !== t &&
            o.getProperty(a, "autoAlpha") === 1 &&
            (o.killTweensOf(a), o.set(a, { scale: 1, autoAlpha: 1, zIndex: p }), (p += 1));
        }),
        o.killTweensOf(t),
        o.set(t, { autoAlpha: 1, scale: w, zIndex: p }),
        o.to(t, {
          scale: 1,
          duration: z,
          ease: B,
          overwrite: "auto",
          onComplete: () => {
            n === v &&
              (u.forEach((a) => {
                if (a.dataset.workImage === e) {
                  o.set(a, { scale: 1, autoAlpha: 1, zIndex: 1 });
                  return;
                }
                I(a);
              }),
              (p = 1));
          },
        }));
    },
    _ = () => {
      (X.forEach((e) => {
        e.style.removeProperty("opacity");
      }),
        b.forEach((e) => {
          e.style.setProperty("opacity", "0");
        }),
        d.length > 0 && o.to(d, { scaleX: 0, duration: 1, ease: "power3.out", overwrite: "auto" }));
    },
    $ = (e) => {
      if (!window.matchMedia("(min-width: 768px)").matches) return;
      const t = Number(e);
      if (
        (X.forEach((r, n) => {
          r.style.setProperty("opacity", n === t ? "1" : "0.25");
        }),
        b.forEach((r, n) => {
          r.style.setProperty("opacity", n === t ? "1" : "0");
        }),
        d.length > 0)
      ) {
        o.to(d, { scaleX: 0, duration: 0.3, ease: "power3.out", overwrite: "auto" });
        const r = d[t];
        r instanceof HTMLElement && o.to(r, { scaleX: 1, duration: 1, ease: "power3.out", overwrite: "auto" });
      }
    };
  d.forEach((e) => o.set(e, { scaleX: 0 }));
  const P = [],
    x = window.matchMedia("(min-width: 768px)");
  let h = 0,
    y = 0,
    O = !1,
    c = null;
  const T = (e) => {
      (V(e), $(e));
    },
    R = () => {
      (F(), _());
    },
    ee = () => {
      if (!x.matches) return null;
      const e = i.querySelector("[data-work-item-index]:focus-within");
      if (e) return e;
      if (O) {
        for (let t = k.length - 1; t >= 0; t--) {
          const r = k[t],
            n = r.getBoundingClientRect();
          if (h >= n.left && h <= n.right && y >= n.top && y <= n.bottom) return r;
        }
        for (const t of document.elementsFromPoint(h, y)) {
          const r = t.closest("[data-work-item-index]");
          if (r instanceof HTMLElement && i.contains(r)) return r;
        }
      }
      return i.querySelector("[data-work-item-index]:hover");
    },
    te = () => {
      if (!x.matches) return;
      const t = ee()?.dataset.workItemIndex ?? null;
      if (t === c) return;
      const r = c;
      if (((c = t), t)) T(t);
      else if (r !== null) {
        if (l?.matches(":hover")) return;
        R();
      }
    },
    N = () => {
      c !== null && ((c = null), R());
    };
  let A = !1;
  const s = () => {
      A ||
        ((A = !0),
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            ((A = !1), te());
          });
        }));
    },
    U = () => {
      x.matches && s();
    },
    E = (e) => {
      e.pointerType !== "touch" && ((h = e.clientX), (y = e.clientY), (O = !0));
    },
    W = (e = {}) =>
      !(l instanceof HTMLElement) || J.length === 0
        ? null
        : L.create({
            trigger: l,
            once: !0,
            ...e,
            onEnter: () => {
              ((m = o.timeline({ onComplete: s })),
                m.add(ne([l], { duration: 1, staggerEach: 0.12 })),
                C.length > 0 &&
                  m.to(C, { scaleX: 1, duration: 1, ease: "power3.out", stagger: 0.12, overwrite: "auto" }, 0));
            },
          }),
    q = o.matchMedia();
  (q.add("(min-width: 768px)", () => {
    const e = W({ containerAnimation: Z(), start: "left 50%" }),
      t = L.create({
        trigger: i,
        containerAnimation: Z(),
        start: "left 100%",
        end: "right 0%",
        onUpdate: s,
        onEnter: s,
        onEnterBack: s,
        onLeave: N,
        onLeaveBack: N,
      });
    return () => {
      (e?.kill(), t.kill());
    };
  }),
    q.add("(max-width: 767px)", () => {
      const e = W({ start: "top 85%" });
      return () => e?.kill();
    }),
    F(!0),
    document.addEventListener("pointermove", E, { passive: !0 }),
    document.addEventListener("pointerdown", E, { passive: !0 }),
    i.addEventListener("pointerenter", s),
    L.addEventListener("scrollEnd", U));
  const D = (e) => {
    const t = e.relatedTarget;
    (t instanceof Node && l?.contains(t)) || s();
  };
  (l?.addEventListener("pointerleave", D),
    P.push(() => {
      l?.removeEventListener("pointerleave", D);
    }),
    k.forEach((e) => {
      const t = e.dataset.workItemIndex;
      if (!t) return;
      const r = () => {
          ((c = t), T(t));
        },
        n = (H) => {
          const f = H.relatedTarget;
          (f instanceof Node && l?.contains(f)) || s();
        },
        a = () => {
          ((c = t), T(t));
        },
        Y = (H) => {
          const f = H.relatedTarget;
          (f instanceof Element && i.contains(f.closest("[data-work-item-index]"))) || s();
        };
      (e.addEventListener("pointerenter", r),
        e.addEventListener("pointerleave", n),
        e.addEventListener("focusin", a),
        e.addEventListener("focusout", Y),
        P.push(() => {
          (e.removeEventListener("pointerenter", r),
            e.removeEventListener("pointerleave", n),
            e.removeEventListener("focusin", a),
            e.removeEventListener("focusout", Y));
        }));
    }),
    re(),
    window.addEventListener(
      "pagehide",
      (e) => {
        e.persisted ||
          (j(),
          document.removeEventListener("pointermove", E),
          document.removeEventListener("pointerdown", E),
          i.removeEventListener("pointerenter", s),
          L.removeEventListener("scrollEnd", U),
          G(),
          q.revert(),
          m?.kill(),
          P.forEach((t) => t()));
      },
      { once: !0 },
    ));
});

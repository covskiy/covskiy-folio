import { p as f } from "./motion.C0Ky0Fmd.js";
import { g as t, S as L } from "./setup.ehf6vWB0.js";
import { s as S } from "./safeRefresh.B6s9ntyA.js";
import { i as P } from "./initScrollLineReveals.rjpb3OL8.js";
import { w as y } from "./loadingIntroGate.BVGlbxOq.js";
const h = "inset(100% 0% 0% 0%)",
  v = "inset(0% 0% 0% 0%)",
  O = "inset(0% 0% 100% 0%)",
  i = 0.8,
  c = "power3.out",
  w = "(min-width: 768px)",
  A = "(max-width: 767px)",
  I = "bottom bottom",
  D = "top top";
function R(l) {
  const u = t.matchMedia(),
    d = [...l.querySelectorAll("[data-service-item]")];
  return (
    u.add(w, () => {
      const n = [];
      return (
        d.forEach((r) => {
          const e = r.querySelector("[data-service-bg-reveal]"),
            o = r.querySelector("[data-service-bg-media]");
          if (!e || !o) return;
          (t.set(e, { clipPath: h, force3D: !0 }), t.set(o, { yPercent: 6, force3D: !0 }));
          const s = () => {
              (t.set(e, { clipPath: h }), t.set(o, { yPercent: 6 }));
            },
            a = () => {
              if ((t.killTweensOf([e, o]), f())) {
                (t.set(e, { clipPath: v }), t.set(o, { yPercent: -3 }));
                return;
              }
              t.timeline()
                .to(e, { clipPath: v, duration: i, ease: c }, 0)
                .to(o, { yPercent: -3, duration: i, ease: c }, 0);
            },
            p = () => {
              if ((t.killTweensOf([e, o]), f())) {
                s();
                return;
              }
              t.timeline({ onComplete: s })
                .to(e, { clipPath: O, duration: i, ease: c }, 0)
                .to(o, { yPercent: -9, duration: i, ease: c }, 0);
            },
            g = (E) => {
              const m = E.relatedTarget;
              (m instanceof Node && r.contains(m)) || p();
            };
          (r.addEventListener("pointerenter", a),
            r.addEventListener("pointerleave", p),
            r.addEventListener("focusin", a),
            r.addEventListener("focusout", g),
            n.push(() => {
              (r.removeEventListener("pointerenter", a),
                r.removeEventListener("pointerleave", p),
                r.removeEventListener("focusin", a),
                r.removeEventListener("focusout", g),
                t.killTweensOf([e, o]),
                s());
            }));
        }),
        () => {
          for (const r of n) r();
        }
      );
    }),
    u.add(A, () => {
      const n = [],
        r = [];
      return (
        d.forEach((e) => {
          const o = e.querySelector("[data-service-bg-reveal]"),
            s = e.querySelector("[data-service-bg-media]");
          if (!o || !s) return;
          if (
            (t.set(o, { clipPath: v, autoAlpha: 0, force3D: !0 }),
            t.set(s, { scale: 1, transformOrigin: "center center", force3D: !0 }),
            f())
          ) {
            t.set(o, { autoAlpha: 1 });
            return;
          }
          const a = t
              .timeline({ paused: !0 })
              .to(o, { autoAlpha: 1, duration: i, ease: c }, 0)
              .to(s, { scale: 1.2, duration: i, ease: c }, 0),
            p = L.create({ trigger: e, start: I, end: D, toggleActions: "play reverse play reverse", animation: a });
          (r.push(a), n.push(p));
        }),
        () => {
          for (const e of n) e.kill();
          for (const e of r) e.kill();
          t.set(
            d
              .flatMap((e) => [e.querySelector("[data-service-bg-reveal]"), e.querySelector("[data-service-bg-media]")])
              .filter(Boolean),
            { clearProps: "all" },
          );
        }
      );
    }),
    () => {
      u.revert();
    }
  );
}
y(() => {
  const l = document.querySelector("[data-services-section]");
  if (!l) return;
  const u = P(l, { horizontalStart: "left 60%" }),
    d = R(l);
  (S(),
    window.addEventListener(
      "pagehide",
      (n) => {
        n.persisted || (u(), d());
      },
      { once: !0 },
    ));
});

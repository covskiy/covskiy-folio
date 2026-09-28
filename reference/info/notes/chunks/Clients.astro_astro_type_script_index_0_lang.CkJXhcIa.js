import { g as B } from "./horizontalScrollContainer.CTQOhTfX.js";
import { s as q } from "./safeRefresh.B6s9ntyA.js";
import { a as C } from "./lineReveal.H_AATCsH.js";
import { g as a, S as M } from "./setup.ehf6vWB0.js";
import { i as I } from "./initScrollLineReveals.rjpb3OL8.js";
import { w as O } from "./loadingIntroGate.BVGlbxOq.js";
O(() => {
  const s = document.querySelector("[data-section='home-clients']");
  if (!(s instanceof HTMLElement)) return;
  const y = s.querySelector("[data-clients-label]"),
    k = y ? I(y, { parallelBlocks: !0, gapBetweenBlocks: 0 }) : () => {},
    n = s.querySelector("[data-clients-list]"),
    p = s.querySelector("[data-clients-mobile-grid]"),
    L = [...s.querySelectorAll("[data-clients-list] [data-line]")],
    E = [...s.querySelectorAll("[data-client-row]")],
    d = E.filter((e) => !e.hasAttribute("data-client-more")),
    f = [...s.querySelectorAll("[data-client-mobile-logo]")];
  let m = null;
  const w = [...s.querySelectorAll("[data-client-text-wrap]")],
    S = s.querySelector("[data-client-more]"),
    b = (e) => {
      window.matchMedia("(min-width: 768px)").matches &&
        w.forEach((t, i) => {
          if (t === S) return;
          const o = i === e;
          t.style.setProperty("opacity", o ? "1" : "0.25");
        });
    },
    v = () => {
      window.matchMedia("(min-width: 768px)").matches &&
        w.forEach((e) => {
          e !== S && e.style.removeProperty("opacity");
        });
    },
    h = [];
  E.forEach((e, t) => {
    const i = () => {
        n?.hasAttribute("data-clients-list-interactive") && b(t);
      },
      o = (c) => {
        if (!n?.hasAttribute("data-clients-list-interactive")) return;
        const l = c.relatedTarget;
        (l instanceof Node && n.contains(l)) || v();
      },
      u = () => {
        n?.hasAttribute("data-clients-list-interactive") && b(t);
      },
      r = (c) => {
        if (!n?.hasAttribute("data-clients-list-interactive")) return;
        const l = c.relatedTarget;
        (l instanceof Element && l.closest("[data-client-row]")) || v();
      };
    (e.addEventListener("pointerenter", i),
      e.addEventListener("pointerleave", o),
      e.addEventListener("focusin", u),
      e.addEventListener("focusout", r),
      h.push(() => {
        (e.removeEventListener("pointerenter", i),
          e.removeEventListener("pointerleave", o),
          e.removeEventListener("focusin", u),
          e.removeEventListener("focusout", r));
      }));
  });
  const A = (e) => {
    if (!n?.hasAttribute("data-clients-list-interactive")) return;
    const t = e.relatedTarget;
    (t instanceof Node && n.contains(t)) || v();
  };
  (n?.addEventListener("pointerleave", A),
    h.push(() => {
      n?.removeEventListener("pointerleave", A);
    }));
  const R = () => {
      n?.setAttribute("data-clients-list-interactive", "");
    },
    T = (e = {}) =>
      !(n instanceof HTMLElement) || L.length === 0
        ? null
        : M.create({
            trigger: n,
            once: !0,
            ...e,
            onEnter: () => {
              ((m = a.timeline({ onComplete: R })), m.add(C([n], { staggerEach: 0.15 })));
              const t = s.querySelector("[data-client-more]"),
                i = t?.querySelector("[data-line]");
              if (t && i) {
                const o = L.length * 0.15;
                (m.set(t, { opacity: 0.5 }, o),
                  m.fromTo(
                    i,
                    { yPercent: 102, force3D: !0 },
                    { yPercent: 0, duration: 1.7, ease: "power3.out", force3D: !0 },
                    o,
                  ));
              }
            },
          }),
    H = () => {
      if (d.length === 0 || d.length !== f.length) return () => {};
      const e = window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        t = [];
      let i = -1;
      const o = () => {
          const r = d[0];
          !p || !r || p.style.setProperty("--client-row-height", `${r.getBoundingClientRect().height}px`);
        },
        u = (r, c = !0) => {
          if (r === i) return;
          const l = f[i],
            P = f[r];
          ((i = r),
            a.to(d, {
              opacity: (x) => (x === r ? 1 : 0.35),
              duration: e ? 0 : 0.45,
              ease: "power3.out",
              overwrite: "auto",
            }),
            l &&
              (a.killTweensOf(l),
              a.to(l, { scale: 0, yPercent: -20, opacity: 0, duration: e ? 0 : 0.8, ease: "power3.out" })),
            a.killTweensOf(P),
            a.fromTo(
              P,
              { scale: c && !e ? 0 : 1, yPercent: 20, opacity: 0 },
              { scale: 1, yPercent: 0, opacity: 1, duration: c && !e ? 0.8 : 0, ease: "power3.out" },
            ));
        };
      return (
        o(),
        document.fonts.ready.then(() => {
          (o(), q());
        }),
        window.addEventListener("resize", o),
        u(0, !1),
        d.forEach((r, c) => {
          t.push(
            M.create({
              trigger: r,
              start: "top center",
              end: "bottom center",
              onEnter: () => u(c),
              onEnterBack: () => u(c),
            }),
          );
        }),
        () => {
          (window.removeEventListener("resize", o),
            t.forEach((r) => r.kill()),
            a.killTweensOf([...d, ...f]),
            a.set(d, { clearProps: "opacity" }),
            a.set(f, { clearProps: "transform,opacity" }),
            p?.style.removeProperty("--client-row-height"));
        }
      );
    },
    g = a.matchMedia();
  (g.add("(min-width: 768px)", () => {
    const e = T({ containerAnimation: B(), start: "left 75%" });
    return () => e?.kill();
  }),
    g.add("(max-width: 767px)", () => {
      const e = T({ start: "top 85%" }),
        t = H();
      return () => {
        (e?.kill(), t());
      };
    }),
    q(),
    window.addEventListener(
      "pagehide",
      (e) => {
        e.persisted || (k(), g.revert(), m?.kill(), h.forEach((t) => t()));
      },
      { once: !0 },
    ));
});

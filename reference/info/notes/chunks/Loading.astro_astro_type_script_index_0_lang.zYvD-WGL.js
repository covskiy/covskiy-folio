import { S as V } from "./index.CFpC6n-h.js";
import { g as t } from "./setup.ehf6vWB0.js";
import { r as ie, a as se } from "./headerTheme.BVy9gA6p.js";
import { a as W, c as le } from "./lineReveal.H_AATCsH.js";
import { l as ce, a as de } from "./loadingLineRevealMotion.BK1HFXxq.js";
import { m as P, b as j, c as z } from "./loadingIntroGate.BVGlbxOq.js";
import { l as R, a as H } from "./loadingTextMotion.CqQT0suC.js";
const x = {
  yearStripScrollDuration: 2.85,
  yearStripScrollEase: "power4.inOut",
  heroSlideDuration: 1.78,
  heroSlideEase: "power4.inOut",
};
function X(e) {
  const a = e.querySelector(".year-strip-cell");
  return a ? a.getBoundingClientRect().height : 0;
}
function ue(e, a) {
  const o = e.querySelector("[data-year-strip]");
  if (!o) return null;
  const c = Number.parseInt(e.dataset.startYear ?? "2013", 10),
    d = Number.parseInt(e.dataset.endYear ?? String(new Date().getFullYear()), 10),
    f = Math.max(0, d - c);
  if (f === 0) return t.timeline();
  const i = X(o) || 1;
  t.set(o, { y: 0, force3D: !0 });
  const s = t.timeline();
  return (
    s.to(o, {
      y: () => -f * (X(o) || i),
      duration: x.yearStripScrollDuration * a,
      ease: x.yearStripScrollEase,
      force3D: !0,
    }),
    s
  );
}
function Y(e) {
  const a = e.querySelector("[data-year-strip]"),
    o = e.querySelector("[data-hero-name]"),
    c = e.querySelector("[data-year-row]"),
    d = e.querySelector("[data-name-row]"),
    f = Number.parseInt(e.dataset.startYear ?? "2013", 10),
    i = Number.parseInt(e.dataset.endYear ?? String(new Date().getFullYear()), 10),
    s = Math.max(0, i - f),
    y = (a != null && X(a)) || 1;
  if ((a && t.set(a, { y: -s * y, force3D: !0 }), c)) {
    const m = c.getBoundingClientRect().height;
    t.set(c, { y: -m, autoAlpha: 0, force3D: !0 });
  }
  (o && t.set(o, { clearProps: "transform" }),
    d && (d.classList.remove("opacity-0"), t.set(d, { opacity: 1 })),
    d?.removeAttribute("aria-hidden"));
}
const p = {
    headerFade: { duration: 2.5, delay: 0.5, ease: "power3.out" },
    stripSlideOverlap: 0.42,
    footerMetaAfterTaglineStart: 0.3,
    taglineAfterLastNameCharStart: 0.4,
    taglineLineStagger: ce,
    baseOverlayHeight: { duration: 1.1, ease: "power2.inOut" },
  },
  fe = "#3A3632";
function ee(e) {
  return e.replace(/\/$/, "") || "/";
}
function pe() {
  if (
    ee(window.location.pathname) !== "/" ||
    performance.getEntriesByType("navigation")[0]?.type === "reload" ||
    !document.referrer
  )
    return !1;
  try {
    const a = new URL(document.referrer);
    return a.origin !== window.location.origin ? !1 : ee(a.pathname) !== "/";
  } catch {
    return !1;
  }
}
function te(e, a) {
  e.dataset.headerBg = fe;
  const o = ie(e);
  o && se(a, o);
}
function ye() {
  return de();
}
function me(e) {
  const a = e.querySelector("[data-clock]");
  if (!a) return () => {};
  const o = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Ho_Chi_Minh",
      hour: "2-digit",
      minute: "2-digit",
      hour12: !1,
    }),
    c = () => {
      a.textContent = o.format(new Date());
    };
  c();
  const d = window.setInterval(c, 3e4);
  return () => window.clearInterval(d);
}
function ge(e, a) {
  const o = e.querySelector("[data-year-row]"),
    c = e.querySelector("[data-hero-name]"),
    d = e.querySelector("[data-name-heading]"),
    f = e.querySelector("[data-loading-journey-line]"),
    i = [...e.querySelectorAll("[data-reveal-line]:not([data-loading-tagline])")],
    s = e.querySelector("[data-loading-tagline]");
  (t.set(a, { opacity: 1, clearProps: "opacity" }),
    o && t.set(o, { y: 0, opacity: 1, clearProps: "transform" }),
    c && t.set(c, { clearProps: "transform" }),
    Y(e),
    t.set(d, { opacity: 1, clearProps: "all" }));
  const y = [...e.querySelectorAll("[data-line]")];
  (t.killTweensOf(y),
    t.set(y, { clearProps: "willChange,transform,opacity" }),
    t.set(y, { opacity: 1, yPercent: 0 }),
    t.set(i, { opacity: 1, clearProps: "opacity" }),
    s && (z(), t.set(s, { opacity: 1, clearProps: "opacity" })),
    f && t.set(f, { opacity: 0, clearProps: "transform" }));
  const m = e.querySelector("[data-loading-base-overlay]");
  (m && t.set(m, { scaleX: 1, height: "100vh", force3D: !0, transformOrigin: "0% 100%" }), te(e, a), j());
}
function he() {
  const e = document.querySelector("[data-section='loading']"),
    a = document.querySelector("[data-intro-header]");
  if (!e || !a) return (P(), () => {});
  const o = me(e);
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches)
    return (
      ge(e, a),
      P(),
      () => {
        o();
      }
    );
  const d = e.querySelector("[data-hero-year]"),
    f = e.querySelector("[data-hero-name]"),
    i = e.querySelector("[data-year-row]"),
    s = e.querySelector("[data-name-row]"),
    y = e.querySelector("[data-name-heading]"),
    m = e.querySelector("[data-loading-journey-line]"),
    E = e.querySelector("[data-loading-tagline]"),
    F = [...e.querySelectorAll("[data-reveal-line]:not([data-loading-tagline])")],
    h = e.querySelector("[data-loading-base-overlay]");
  if (!d || !f || !i || !s || !y || !m)
    return (
      P(),
      () => {
        o();
      }
    );
  let T = [];
  const S = [];
  let v = null,
    _ = !1,
    O = 0;
  const U = () => {
    O ||
      (O = requestAnimationFrame(() => {
        if (((O = 0), _)) {
          Y(e);
          return;
        }
        if (!v) return;
        const w = v.time();
        (v.invalidate(), v.time(w, !1));
      }));
  };
  window.addEventListener("resize", U, { passive: !0 });
  const ae = t.context(() => {
    requestAnimationFrame(() => {
      const n = ye(),
        l = pe();
      ((T = []),
        t.set(s, { opacity: 0 }),
        t.set(y, { opacity: 1 }),
        t.set(F, { opacity: 0 }),
        E && t.set(E, { opacity: 0 }),
        t.set(m, { opacity: 0, y: 0, force3D: !0 }),
        t.set(i, { opacity: 0, y: 0, force3D: !0 }),
        h && t.set(h, { scaleX: l ? 1 : 0, height: l ? 0 : 8, force3D: !0, transformOrigin: "0% 100%" }),
        l && (Y(e), t.set(s, { opacity: 0 })));
      const r = t.timeline({ defaults: { ease: "power3.out" } });
      ((v = r), r.addLabel("stripGo", 0), l || r.set(i, { opacity: 1, force3D: !0 }, "stripGo"));
      const b = l ? null : ue(e, n),
        M = l ? 0 : (b?.duration() ?? 0),
        Z = p.stripSlideOverlap * n,
        J = [...e.querySelectorAll("[data-year-start-text]")],
        B = t.timeline();
      if (!l && J.length > 0) {
        const u = [];
        for (const g of J) {
          const D = new V(g, { types: "chars" });
          (T.push(D),
            u.push(
              ...(D.chars?.filter(
                ($) =>
                  $.textContent &&
                  $.textContent !==
                    `
` &&
                  $.textContent !== "",
              ) ?? []),
            ));
        }
        u.length > 0 &&
          B.fromTo(
            u,
            { yPercent: R.yPercent, opacity: 1 },
            { yPercent: 0, opacity: 1, duration: R.duration * n, ease: R.ease, force3D: !0, stagger: R.stagger * n },
          );
      }
      const C = B.duration();
      if (b !== null && b.duration() > 0.001) {
        (r.add(B, "stripGo"),
          r.add(b, `stripGo+=${C}`),
          h && r.to(h, { scaleX: 1, duration: M, ease: x.yearStripScrollEase, force3D: !0 }, `stripGo+=${C}`));
        const u = C + b.duration();
        r.addLabel("handoff", `stripGo+=${Math.max(0.06, u - Z)}`);
      } else
        C > 0.001
          ? (r.add(B, "stripGo"), r.addLabel("handoff", `stripGo+=${Math.max(0.06, C - Z)}`))
          : r.addLabel("handoff", "stripGo+=0.12");
      r.to(
        a,
        { opacity: 1, duration: p.headerFade.duration * n, delay: p.headerFade.delay * n, ease: p.headerFade.ease },
        0,
      );
      const re = i.getBoundingClientRect().height || i.offsetHeight || 1;
      t.set(f, { clearProps: "transform" });
      const oe = [...y.querySelectorAll("[data-name-line-text]")],
        q = [];
      for (const u of oe) {
        const g = new V(u, { types: "words" });
        T.push(g);
        for (const D of g.words ?? [])
          D.textContent !==
            `
` &&
            D.textContent !== "" &&
            q.push(D);
      }
      const I = x.heroSlideDuration * n;
      (l || r.add(W([m], { scale: n, splitCollector: S, revertOnComplete: !1 }), "stripGo"),
        l ||
          (r.to(
            i,
            {
              y: () => -(i.getBoundingClientRect().height || i.offsetHeight || re),
              duration: I,
              ease: x.heroSlideEase,
              force3D: !0,
            },
            "handoff",
          ),
          r.add(le([m], { scale: n, splitCollector: S }), "handoff")));
      const A = l ? I * 0.12 : I * 0.5,
        L = E ? W([E], { scale: n, splitCollector: S, staggerEach: p.taglineLineStagger }) : null,
        K = F.length > 0 ? W(F, { scale: n, parallelBlocks: !0, splitCollector: S }) : null,
        Q = (u) => {
          if (!K) return;
          const g = u ? `<+=${p.footerMetaAfterTaglineStart * n}` : `handoff+=${A}`;
          r.add(K, g);
        },
        k = `handoff+=${A}`;
      r.set(s, { opacity: 1 }, k);
      const G = t.timeline({
        onComplete: () => {
          (s.removeAttribute("aria-hidden"), t.set(q, { clearProps: "transform,transformOrigin" }));
        },
      });
      if (q.length > 0) {
        if (
          (G.fromTo(
            q,
            { yPercent: H.yPercent, opacity: 1, transformOrigin: H.transformOrigin },
            {
              yPercent: 0,
              opacity: 1,
              transformOrigin: H.transformOrigin,
              duration: H.duration * n,
              ease: H.ease,
              force3D: !1,
              stagger: H.stagger * n,
            },
          ),
          r.add(G, k),
          L)
        ) {
          const u = R.stagger * n * Math.max(0, q.length - 1),
            g = `handoff+=${A + u + p.taglineAfterLastNameCharStart * n}`;
          (r.call(z, [], g), r.add(L, g));
        }
        Q(L !== null);
      } else (s.removeAttribute("aria-hidden"), L && (r.call(z, [], k), r.add(L, k)), Q(L !== null));
      const ne = q.length > 0 ? A + G.duration() : A,
        N = l ? "handoff" : M > 0.001 ? `stripGo+=${C + M}` : `handoff+=${ne}`;
      (h &&
        (r.call(j, [], N),
        !l && M <= 0.001 && r.set(h, { scaleX: 1, force3D: !0 }, N),
        r.to(
          h,
          {
            height: l ? "100%" : "100vh",
            duration: p.baseOverlayHeight.duration * n,
            ease: p.baseOverlayHeight.ease,
            force3D: !0,
          },
          N,
        ),
        r.call(te, [e, a], `<+=${p.baseOverlayHeight.duration * n}`)),
        r.eventCallback("onComplete", () => {
          ((_ = !0), (v = null), Y(e), P());
        }));
    });
  }, e);
  return () => {
    (j(),
      P(),
      o(),
      window.removeEventListener("resize", U),
      O && cancelAnimationFrame(O),
      ae.revert(),
      T.forEach((w) => {
        w.revert();
      }),
      (T.length = 0),
      S.forEach((w) => {
        w.revert();
      }),
      (S.length = 0));
  };
}
const Se = he();
window.addEventListener(
  "pagehide",
  (e) => {
    e.persisted || Se();
  },
  { once: !0 },
);

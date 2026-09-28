import { g as a } from "./setup.ehf6vWB0.js";
import { s as X, r as V, c as F } from "./initPageTransitions.Ca9oQZ18.js";
import { g as q, s as I, a as W, b as $ } from "./menuIconBars.BHRpb_Rb.js";
import { a as D } from "./headerTheme.BVy9gA6p.js";
import { c as z, a as B } from "./lineReveal.H_AATCsH.js";
import { i as G } from "./initLinkUnderline.DiQWWF0g.js";
import { s as N } from "./documentScrollLock.Bf2ZIqRA.js";
import { p as w } from "./motion.C0Ky0Fmd.js";
const p = {
    yPercent: 102,
    staggerEach: 0.07,
    duration: 1,
    ease: "power2.out",
    gapBetweenBlocks: 0.15,
    socialBlockStagger: 0.1,
  },
  L = { startOffset: 0.5, duration: 0.7, ease: "power2.out", closeDuration: 0.28, closeEase: "power2.in" },
  K = "#2e2b28",
  j = 0.85,
  J = { bg: "#2e2b28", text: "#f3eee8", border: "#5a524d" };
function k(e) {
  return e.querySelector('[data-nav-item][data-nav-active="true"]')?.querySelector("[data-nav-active-line]") ?? null;
}
function Q(e) {
  return [...e.querySelectorAll("[data-nav-item]")].findIndex((r) => r.dataset.navActive === "true");
}
function Y(e) {
  (a.killTweensOf(e.querySelectorAll("[data-nav-active-line]")),
    a.set(e.querySelectorAll("[data-nav-active-line]"), {
      scaleX: 0,
      transformOrigin: "0% 50%",
      clearProps: "willChange",
    }));
}
function Z(e) {
  const n = window.location.pathname,
    r = window.location.hash;
  if (e === "/") return (n === "/" || n === "") && (r === "" || r === "#" || r === "#site-top");
  if (e.startsWith("/#")) return n === "/" && r === e.slice(1);
  if (e.startsWith("/")) {
    const l = e.replace(/\/$/, "") || "/";
    return (n.replace(/\/$/, "") || "/") === l;
  }
  return !1;
}
function ee(e) {
  const n = e.getAttribute("href") ?? "";
  if ((e.target && e.target !== "_self") || e.hasAttribute("download")) return !0;
  let r;
  try {
    r = new URL(n, window.location.href);
  } catch {
    return !1;
  }
  return r.protocol !== "http:" && r.protocol !== "https:" ? !0 : r.origin !== window.location.origin;
}
function b(e) {
  for (const n of e.querySelectorAll("[data-nav-item]")) {
    if (!(n instanceof HTMLAnchorElement)) continue;
    const r = n.getAttribute("href");
    if (!r) continue;
    Z(r)
      ? (n.setAttribute("aria-current", "page"), (n.dataset.navActive = "true"))
      : (n.removeAttribute("aria-current"), delete n.dataset.navActive);
  }
}
function te(e, n, r) {
  (a.set(n, { clearProps: "clipPath" }),
    r.forEach((m) => {
      m.revert();
    }),
    (r.length = 0));
  const l = e.querySelectorAll("[data-reveal-line]");
  a.set(l, { opacity: 0, clearProps: "transform" });
  const i = e.querySelectorAll(".line");
  (a.killTweensOf(i), a.set(i, { clearProps: "willChange,transform,opacity" }), Y(e));
}
function re() {
  const e = document.querySelector("#fullscreen-menu"),
    n = document.querySelector("#menu-toggle"),
    r = document.querySelector("[data-menu-reveal]"),
    l = document.querySelector("[data-intro-header]"),
    i = document.querySelector("main");
  if (!e || !n || !r) return () => {};
  let m = !1,
    c = null,
    E = null;
  const f = [],
    A = () => {
      !l || !E || (D(l, E), (E = null));
    },
    R = () => [...e.querySelectorAll("[data-nav-item]")].map((t) => [...t.querySelectorAll("[data-reveal-line]")]),
    C = () => [...e.querySelectorAll("[data-reveal-line]")],
    H = () => {
      (f.forEach((t) => {
        t.revert();
      }),
        (f.length = 0));
    },
    O = (t) => {
      t.key !== "Escape" || !e.open || m || (t.preventDefault(), g());
    },
    _ = (t) => {
      if (w()) {
        (a.set(r, { clearProps: "clipPath" }), a.set(C(), { opacity: 1, clearProps: "transform" }));
        const h = k(e);
        (h && a.set(h, { scaleX: 1, transformOrigin: "0% 50%" }), t?.());
        return;
      }
      const o = R(),
        s = e.querySelector("[data-menu-close]"),
        v = [...e.querySelectorAll("[data-social-link][data-reveal-line]")],
        u = a.timeline({
          defaults: { ease: "power3.out" },
          onComplete: () => {
            ((c = null), t?.());
          },
        });
      ((c = u), u.to(r, { clipPath: "inset(0 0% 0 0)", duration: 0.88 }, 0));
      for (const [h, S] of o.entries())
        S.length !== 0 &&
          u.add(
            B(S, { ...p, parallelBlocks: !0, revertOnComplete: !1, splitCollector: f }),
            0.14 + h * p.gapBetweenBlocks,
          );
      s && u.add(B([s], { ...p, revertOnComplete: !1, splitCollector: f }), 0.12);
      for (const [h, S] of v.entries())
        u.add(B([S], { ...p, revertOnComplete: !1, splitCollector: f }), 0.22 + h * p.socialBlockStagger);
      const d = k(e),
        y = Q(e);
      d &&
        y >= 0 &&
        (a.set(d, { scaleX: 0, transformOrigin: "0% 50%", willChange: "transform", force3D: !0 }),
        u.to(
          d,
          {
            scaleX: 1,
            duration: L.duration,
            ease: L.ease,
            force3D: !0,
            onComplete: () => {
              a.set(d, { clearProps: "willChange" });
            },
          },
          0.14 + y * p.gapBetweenBlocks + L.startOffset,
        ));
    },
    P = (t, o = !1, s) => {
      c && (c.kill(), (c = null));
      const v = q();
      if (o) {
        (v && I(v), s?.(), t());
        return;
      }
      if ((v && $(v), w())) {
        (s?.(), t());
        return;
      }
      const u = C(),
        d = k(e),
        y = a.timeline({ defaults: { ease: "power3.in" }, onComplete: t });
      (d && y.to(d, { scaleX: 0, duration: L.closeDuration, ease: L.closeEase, force3D: !0 }, 0),
        y
          .add(z(u, { ...p, parallelBlocks: !0, splitCollector: f }), 0)
          .to(r, { clipPath: "inset(0 100% 0 0)", duration: 0.58 }, 0.08)
          .call(() => s?.(), void 0, 0.66));
    },
    x = () => {
      if ((b(e), e.open)) return;
      (l &&
        ((E = {
          bg: l.style.getPropertyValue("--header-bg"),
          text: l.style.getPropertyValue("--header-text"),
          border: l.style.getPropertyValue("--header-border"),
        }),
        D(l, J)),
        w() || a.set(r, { clipPath: "inset(0 100% 0 0)" }),
        e.show(),
        N(!0),
        n.setAttribute("aria-expanded", "true"),
        document.addEventListener("keydown", O, !0),
        i instanceof HTMLElement && (i.inert = !0));
      const t = q();
      if ((t && W(t), w())) {
        (a.set(r, { clearProps: "clipPath" }), a.set(C(), { opacity: 1, clearProps: "transform" }));
        const o = k(e);
        o && a.set(o, { scaleX: 1, transformOrigin: "0% 50%" });
        const s = e.querySelector("[data-menu-close]");
        s instanceof HTMLElement && s.focus();
        return;
      }
      _(() => {
        const o = e.querySelector("[data-menu-close]");
        o instanceof HTMLElement && o.focus();
      });
    },
    g = (t) => {
      if (!e.open || m) return;
      m = !0;
      const o = () => {
        (e.close(), A(), te(e, r, f), (m = !1), t && window.location.assign(t));
      };
      if (w()) {
        const s = q();
        (s && I(s), o());
        return;
      }
      if (t) {
        try {
          (X(V(t, K)),
            F(j, () => {
              P(o, !0, A);
            }));
        } catch {
          P(o, !0, A);
        }
        return;
      }
      P(o, !1, A);
    };
  n.addEventListener("click", () => {
    e.open ? g() : x();
  });
  for (const t of e.querySelectorAll("[data-menu-close]")) t.addEventListener("click", () => g());
  e.addEventListener("close", () => {
    (document.removeEventListener("keydown", O, !0),
      i instanceof HTMLElement && (i.inert = !1),
      N(!1),
      n.setAttribute("aria-expanded", "false"),
      n.focus());
  });
  for (const t of e.querySelectorAll("a[href]"))
    t.addEventListener("click", (o) => {
      const s = t.getAttribute("href") ?? "";
      if (s === "#" || s === "") {
        (o.preventDefault(), g());
        return;
      }
      ee(t) || (o.preventDefault(), g(s));
    });
  const T = () => b(e),
    M = () => b(e);
  (window.addEventListener("hashchange", T), window.addEventListener("popstate", M), b(e));
  const U = G(e);
  return () => {
    (window.removeEventListener("hashchange", T),
      window.removeEventListener("popstate", M),
      U(),
      c && (c.kill(), (c = null)),
      H());
  };
}
const ne = re();
window.addEventListener(
  "pagehide",
  (e) => {
    e.persisted || ne();
  },
  { once: !0 },
);

import { m as p, w as g, a as w } from "./loadingIntroGate.BVGlbxOq.js";
import { g as u, S as m } from "./setup.ehf6vWB0.js";
import { p as v } from "./motion.C0Ky0Fmd.js";
import { o as f } from "./documentScroll.C4Kpgcwa.js";
import { H as S, h as L, g as E, r as y, a as T } from "./headerTheme.BVy9gA6p.js";
import { g as H, s as q, c as I, d as b } from "./menuIconBars.BHRpb_Rb.js";
function F() {
  const e = document.querySelector("[data-intro-header]");
  if (!(!e || document.querySelector("[data-section='loading']"))) {
    if ((p(), v())) {
      u.set(e, { opacity: 1 });
      return;
    }
    u.to(e, { opacity: 1, duration: 0.8, ease: "power3.out" });
  }
}
function M() {
  const e = document.documentElement.scrollHeight - window.innerHeight;
  return e <= 0 ? 0 : Math.min(1, Math.max(0, window.scrollY / e));
}
function A() {
  const e = document.querySelector("[data-header-scroll-progress]");
  if (!e) return () => {};
  const r = window.matchMedia("(min-width: 768px)");
  let n = 0;
  const o = () => {
      const s = M();
      e.style.transform = r.matches ? `scaleY(${s})` : `scaleX(${s})`;
    },
    t = () => {
      n ||
        (n = requestAnimationFrame(() => {
          ((n = 0), o());
        }));
    };
  o();
  const i = f(t);
  return (
    window.addEventListener("scroll", t, { passive: !0 }),
    window.addEventListener("resize", t, { passive: !0 }),
    () => {
      (i(),
        window.removeEventListener("scroll", t),
        window.removeEventListener("resize", t),
        n && cancelAnimationFrame(n),
        e.style.removeProperty("transform"));
    }
  );
}
function B() {
  const e = document.querySelector("[data-intro-header]");
  if (!e) return () => {};
  const r = [...document.querySelectorAll(S)];
  if (r.length === 0) return () => {};
  e.classList.add(...L().split(/\s+/).filter(Boolean));
  let n = null,
    o = "",
    t = 0;
  const i = (d) => {
      if (!d) return;
      const c = y(d);
      if (!c) return;
      const l = `${c.bg}|${c.text}|${c.border}`;
      (d === n && l === o) || ((n = d), (o = l), T(e, c));
    },
    s = () => {
      i(E(r, e));
    },
    a = () => {
      t ||
        (t = requestAnimationFrame(() => {
          ((t = 0), s());
        }));
    };
  (s(), m.addEventListener("refresh", a));
  const h = f(a);
  return (
    window.addEventListener("scroll", a, { passive: !0 }),
    window.addEventListener("resize", a, { passive: !0 }),
    () => {
      (m.removeEventListener("refresh", a),
        h(),
        window.removeEventListener("scroll", a),
        window.removeEventListener("resize", a),
        t && cancelAnimationFrame(t));
    }
  );
}
function C() {
  const e = document.querySelector("#menu-toggle"),
    r = H();
  if (!e || !r) return;
  const n = !!document.querySelector("[data-section='loading']"),
    o = () => {
      e.disabled = !1;
    },
    t = () => {
      b(r, o);
    };
  if (!n) {
    (q(r), o());
    return;
  }
  I(r);
  let i = !1;
  const s = () => {
    i || ((i = !0), t());
  };
  (w(s), g(s));
}
F();
C();
const R = B(),
  $ = A();
window.addEventListener(
  "pagehide",
  (e) => {
    e.persisted || (R(), $());
  },
  { once: !0 },
);

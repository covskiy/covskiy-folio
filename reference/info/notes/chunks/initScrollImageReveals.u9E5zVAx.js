import { p as u } from "./motion.C0Ky0Fmd.js";
import { g as P } from "./horizontalScrollContainer.CTQOhTfX.js";
import { g as c, S as x } from "./setup.ehf6vWB0.js";
function R(e) {
  const t = [];
  for (const i of e.querySelectorAll("[data-reveal-image-shell]")) {
    const o = i.querySelector("[data-reveal-image-overlay]"),
      a = i.querySelector("[data-reveal-image]");
    o && a && t.push({ overlay: o, wrapper: a });
  }
  return t;
}
function l(e, t) {
  e.style.clipPath = `inset(0 ${t}% 0 0)`;
}
function g(e, t) {
  (e.classList.add("opacity-0"),
    c.set(e, { opacity: 0, visibility: "hidden" }),
    l(e, 100),
    t.classList.remove("opacity-0"),
    c.set(t, { opacity: 1, xPercent: 0, clearProps: "clipPath,transform" }),
    t.style.removeProperty("clip-path"));
}
function S(e, t, i, o, a, s) {
  const n = { right: 100 };
  (l(e, n.right),
    c.set(e, { xPercent: a, force3D: !0 }),
    s
      .to(n, { right: 0, duration: t, ease: i, onUpdate: () => l(e, n.right) }, o)
      .to(e, { xPercent: 0, duration: t, ease: i, force3D: !0 }, o));
}
function p(e, t, i, o, a) {
  const s = { right: 100 };
  (l(e, s.right), a.to(s, { right: 0, duration: t, ease: i, onUpdate: () => l(e, s.right) }, o));
}
function h(e, t, i = {}) {
  const o = i.duration ?? 0.7,
    a = i.imageDelay ?? 0.2,
    s = i.xPercent ?? -10,
    n = i.ease ?? "power2.out",
    r = c.timeline({ onComplete: () => g(e, t) });
  return (p(e, o, n, 0, r), S(t, o, n, a, s, r), r);
}
function d(e, t, i = {}) {
  (c.set(e, { opacity: 1, visibility: "visible" }),
    l(e, 100),
    l(t, 100),
    c.set(t, { xPercent: i.xPercent ?? -10, force3D: !0 }));
}
function b(e, t, i = {}) {
  return u()
    ? (g(e, t), c.timeline())
    : (d(e, t, i), t.classList.remove("opacity-0"), c.set(t, { opacity: 1 }), h(e, t, i));
}
function L(e, t = {}) {
  const i = R(e);
  if (i.length === 0) return () => {};
  if (u()) {
    for (const { overlay: n, wrapper: r } of i) g(n, r);
    return () => {};
  }
  const o = [],
    a = ({ overlay: n, wrapper: r }, f, y) => {
      d(n, r, t);
      let m = !1;
      const v = x.create({
        ...f,
        trigger: r,
        once: !0,
        onEnter: () => {
          m || ((m = !0), r.classList.remove("opacity-0"), c.set(r, { opacity: 1 }), o.push(h(n, r, t)));
        },
      });
      y.push(v);
    },
    s = c.matchMedia();
  return (
    s.add("(min-width: 768px)", () => {
      const n = [],
        r = t.containerAnimation ?? P();
      for (const f of i) a(f, { containerAnimation: r, start: t.horizontalStart ?? "left 80%" }, n);
      return () => {
        for (const f of n) f.kill();
      };
    }),
    s.add("(max-width: 767px)", () => {
      const n = [];
      for (const r of i) a(r, { start: t.start ?? "top 80%" }, n);
      return () => {
        for (const r of n) r.kill();
      };
    }),
    () => {
      s.revert();
      for (const n of o) n.kill();
    }
  );
}
export { L as i, b as p };

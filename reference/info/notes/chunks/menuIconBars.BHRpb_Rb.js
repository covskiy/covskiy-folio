import { g as r } from "./setup.ehf6vWB0.js";
import { p as u } from "./motion.C0Ky0Fmd.js";
const i = { lower: "[data-menu-icon-bar='lower']", upper: "[data-menu-icon-bar='upper']" };
function d() {
  const t = document.querySelector(i.lower),
    e = document.querySelector(i.upper);
  return !t || !e ? null : { lower: t, upper: e };
}
function w(t) {
  (t.lower.setAttribute("width", "16"), t.upper.setAttribute("x", "16"), t.upper.setAttribute("width", "16"));
}
function a(t) {
  (t.lower.setAttribute("width", "32"), t.upper.setAttribute("x", "0"), t.upper.setAttribute("width", "32"));
}
function s(t) {
  (t.lower.setAttribute("width", "0"), t.upper.setAttribute("x", "32"), t.upper.setAttribute("width", "0"));
}
const n = 2;
function c(t, e) {
  if (u()) {
    (a(t), e?.());
    return;
  }
  r.timeline({ defaults: { ease: "power2.out" }, onComplete: () => e?.() })
    .fromTo(t.lower, { attr: { width: 16 } }, { attr: { width: 32 }, duration: n }, 0)
    .fromTo(t.upper, { attr: { x: 16, width: 16 } }, { attr: { x: 0, width: 32 }, duration: n }, 0);
}
const o = 0.7;
function f(t) {
  if (u()) {
    s(t);
    return;
  }
  (r.killTweensOf([t.lower, t.upper]),
    r
      .timeline({ defaults: { ease: "power2.inOut" } })
      .to(t.lower, { attr: { width: 0 }, duration: o }, 0)
      .to(t.upper, { attr: { x: 32, width: 0 }, duration: o }, 0));
}
function m(t) {
  if (u()) {
    a(t);
    return;
  }
  (r.killTweensOf([t.lower, t.upper]),
    r
      .timeline({ defaults: { ease: "power2.inOut" } })
      .to(t.lower, { attr: { width: 32 }, duration: o }, 0)
      .to(t.upper, { attr: { x: 0, width: 32 }, duration: o }, 0));
}
export { f as a, m as b, w as c, c as d, d as g, a as s };

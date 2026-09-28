import { p as b } from "./motion.C0Ky0Fmd.js";
const m = "[data-header-bg][data-header-text]";
function c(t) {
  return t.getAttribute("aria-hidden") === "true";
}
function f(t, r, e) {
  const n = t.getBoundingClientRect();
  return r >= n.left && r < n.right && e >= n.top && e < n.bottom;
}
function T(t) {
  if (c(t)) return null;
  const r = t.dataset.headerBg,
    e = t.dataset.headerText;
  return !r || !e ? null : { bg: r, text: e, border: t.dataset.headerBorder ?? "#5a524d" };
}
function R(t, r) {
  const e = r.getBoundingClientRect(),
    n = e.left + e.width / 2,
    a = e.top + e.height / 2,
    d = t.find((o) => o.hasAttribute("data-work-detail-panel") && !c(o) && f(o, n, a));
  if (d) return d;
  for (const o of t) if (!c(o) && f(o, n, a)) return o;
  const g = e.left,
    h = e.right;
  let l = null,
    s = 0;
  for (const o of t) {
    if (c(o)) continue;
    const i = o.getBoundingClientRect();
    if (a < i.top || a >= i.bottom) continue;
    const u = Math.min(i.right, h) - Math.max(i.left, g);
    u > s && ((s = u), (l = o));
  }
  return l;
}
function x(t, r) {
  (t.style.setProperty("--header-bg", r.bg),
    t.style.setProperty("--header-text", r.text),
    t.style.setProperty("--header-border", r.border));
  for (const e of t.querySelectorAll("svg rect")) e.setAttribute("fill", r.text);
}
function y() {
  return b() ? "" : "transition-[background-color,color,border-color] duration-500 ease-out";
}
export { m as H, x as a, R as g, y as h, T as r };

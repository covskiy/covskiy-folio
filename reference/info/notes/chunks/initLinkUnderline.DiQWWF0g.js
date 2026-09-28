import { p as v } from "./motion.C0Ky0Fmd.js";
const l = "underline-fill-forward",
  h = "underline-clear-forward",
  p = () => window.matchMedia("(hover: hover) and (pointer: fine)").matches;
function m(e, a) {
  const n = v(),
    s = a === "from";
  let o = s,
    i = s,
    d = !1;
  const u = (t) => {
    ((e.dataset.underlineFilled = String(t)), (e.dataset.underlinePhase = "idle"), (o = t), (i = t), (d = !1));
  };
  u(s);
  const c = () => {
      if (n) {
        const t = e.matches(":hover") || e.matches(":focus-within");
        u(a === "from" ? !t : t);
        return;
      }
      if (d || o === i) {
        ((e.dataset.underlineFilled = String(o)), d || (e.dataset.underlinePhase = "idle"));
        return;
      }
      ((d = !0), (e.dataset.underlinePhase = i ? "fill" : "clear"));
    },
    r = () => {
      if (!p()) {
        ((i = s), c());
        return;
      }
      const t = e.matches(":hover") || e.matches(":focus-within");
      ((i = a === "from" ? (t ? !1 : s) : t), c());
    },
    f = (t) => {
      t.target !== e ||
        t.pseudoElement !== "::after" ||
        (t.animationName !== l && t.animationName !== h) ||
        ((o = t.animationName === l),
        (d = !1),
        (e.dataset.underlineFilled = String(o)),
        (e.dataset.underlinePhase = "idle"),
        o !== i && c());
    };
  return (
    e.addEventListener("pointerenter", r),
    e.addEventListener("pointerleave", r),
    e.addEventListener("focusin", r),
    e.addEventListener("focusout", r),
    e.addEventListener("animationend", f),
    () => {
      (e.removeEventListener("pointerenter", r),
        e.removeEventListener("pointerleave", r),
        e.removeEventListener("focusin", r),
        e.removeEventListener("focusout", r),
        e.removeEventListener("animationend", f),
        delete e.dataset.underlineFilled,
        delete e.dataset.underlinePhase);
    }
  );
}
function L(e) {
  const a = [...e.querySelectorAll("[data-from-link-underline]")].map((n) => m(n, "from"));
  return () => {
    for (const n of a) n();
  };
}
function F(e) {
  const a = [...e.querySelectorAll("[data-to-link-underline]")].map((n) => m(n, "to"));
  return () => {
    for (const n of a) n();
  };
}
export { L as a, F as i };

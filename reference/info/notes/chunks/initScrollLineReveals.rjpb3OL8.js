import { a as g } from "./lineReveal.H_AATCsH.js";
import { c as d } from "./loadingLineRevealMotion.BK1HFXxq.js";
import { p as h } from "./motion.C0Ky0Fmd.js";
import { g as k } from "./horizontalScrollContainer.CTQOhTfX.js";
import { g as m, S as v } from "./setup.ehf6vWB0.js";
function S(o) {
  const e = [...o.querySelectorAll("[data-reveal-line]")];
  return (o.matches("[data-reveal-line]") && e.unshift(o), e);
}
function w(o, e = {}) {
  const i = S(o);
  if (i.length === 0) return () => {};
  if (h()) return (m.set(i, { opacity: 1, clearProps: "opacity" }), () => {});
  const l = [],
    a = [],
    c = (t, r, n) => {
      let f = !1;
      const p = v.create({
        ...r,
        trigger: t,
        once: !0,
        onEnter: () => {
          if (f) return;
          f = !0;
          const u = g([t], { ...d(t), ...e, splitCollector: l });
          a.push(u);
        },
      });
      n.push(p);
    },
    s = m.matchMedia();
  return (
    s.add("(min-width: 768px)", () => {
      const t = [],
        r = e.containerAnimation ?? k();
      for (const n of i) c(n, { containerAnimation: r, start: e.horizontalStart ?? "left 80%" }, t);
      return () => {
        for (const n of t) n.kill();
      };
    }),
    s.add("(max-width: 767px)", () => {
      const t = [];
      for (const r of i) c(r, { start: e.start ?? "top 80%" }, t);
      return () => {
        for (const r of t) r.kill();
      };
    }),
    () => {
      s.revert();
      for (const t of a) t.kill();
      for (const t of l) t.revert();
      l.length = 0;
    }
  );
}
export { w as i };

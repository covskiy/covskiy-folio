import { p as q } from "./initScrollImageReveals.u9E5zVAx.js";
import { g as w } from "./horizontalScrollContainer.CTQOhTfX.js";
import { s as R } from "./safeRefresh.B6s9ntyA.js";
import { g as m, S as b } from "./setup.ehf6vWB0.js";
import { i as T } from "./initLinkUnderline.DiQWWF0g.js";
import { i as E } from "./initScrollLineReveals.rjpb3OL8.js";
import { a as B } from "./lineReveal.H_AATCsH.js";
import { w as C } from "./loadingIntroGate.BVGlbxOq.js";
import { p as x } from "./motion.C0Ky0Fmd.js";
function G(t) {
  const r = t.querySelector("[data-about-reveal-group-trigger]"),
    o = t.querySelector("[data-about-reveal-label]"),
    a = t.querySelector("[data-about-reveal-intro]"),
    n = t.querySelector("[data-about-reveal-quote]"),
    d = [o, a, n].filter(Boolean),
    f = t.querySelector("[data-about-reveal-group-image-shell]"),
    l = f?.querySelector("[data-reveal-image-overlay]"),
    i = f?.querySelector("[data-reveal-image]");
  if (!r || d.length === 0 || !l || !i) return () => {};
  if (x()) {
    m.set(d, { opacity: 1, clearProps: "opacity" });
    const e = q(l, i);
    return () => e.kill();
  }
  const s = [],
    g = [];
  let v = !1;
  const y = () => {
      if (v) return;
      v = !0;
      const e = m.timeline({ paused: !0 }),
        h = [o, a, n].filter(Boolean),
        S = 0.12;
      h.forEach((L, k) => {
        const u = B([L], { splitCollector: s });
        (u.pause(0), u.paused(!1), e.add(u, k * S));
      });
      const p = q(l, i);
      (p.pause(0), p.paused(!1), e.add(p, h.length * S), g.push(e), e.play(0));
    },
    c = m.matchMedia();
  return (
    c.add("(min-width: 768px)", () => {
      const e = b.create({ trigger: r, containerAnimation: w(), start: "left 80%", once: !0, onEnter: y });
      return () => e.kill();
    }),
    c.add("(max-width: 767px)", () => {
      const e = b.create({ trigger: r, start: "top 80%", once: !0, onEnter: y });
      return () => e.kill();
    }),
    () => {
      c.revert();
      for (const e of g) e.kill();
      for (const e of s) e.revert();
      s.length = 0;
    }
  );
}
C(() => {
  const t = document.querySelector("[data-section='home-about']");
  if (!(t instanceof HTMLElement)) return;
  const r = G(t),
    o = E(t),
    a = T(t);
  (R(),
    window.addEventListener(
      "pagehide",
      (n) => {
        n.persisted || (r(), o(), a());
      },
      { once: !0 },
    ));
});

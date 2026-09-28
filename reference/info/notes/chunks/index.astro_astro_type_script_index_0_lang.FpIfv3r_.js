import { i } from "./initHorizontalScroll.LNLCK81L.js";
import "./setup.ehf6vWB0.js";
import { w as a } from "./loadingIntroGate.BVGlbxOq.js";
import { s as l, o as d } from "./documentScrollLock.Bf2ZIqRA.js";
import { c as m } from "./lenis.UMZrGmQz.js";
const s = document.querySelector("[data-horizontal-story]");
if (s instanceof HTMLElement) {
  let o = null,
    e = () => {},
    n = !1;
  const r = () => {
    (e(), (e = () => {}), o?.destroy(), (o = null));
  };
  (r(),
    (o = m({ startScrollLocked: !n })),
    (e = d((t) => {
      o?.setScrollLocked(t);
    })),
    a(() => {
      ((n = !0), l(!1), o?.setScrollLocked(!1));
    }));
  const c = i(s);
  window.addEventListener(
    "pagehide",
    (t) => {
      t.persisted || (c(), r(), l(!1));
    },
    { once: !0 },
  );
}

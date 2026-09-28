import { g as e } from "./setup.ehf6vWB0.js";
import { c as O } from "./lenis.UMZrGmQz.js";
import { a as w } from "./lineReveal.H_AATCsH.js";
import { c as R } from "./loadingLineRevealMotion.BK1HFXxq.js";
import { p as k } from "./motion.C0Ky0Fmd.js";
import { g as b, c as A, a as I } from "./workDetailPanel.CqkmY_CQ.js";
function M() {
  const a = document.querySelector("[data-work-detail-panel][data-work-detail-variant='page']");
  if (!a) return () => {};
  const u = k(),
    {
      backControl: t,
      dividerLines: l,
      galleryCanvas: i,
      galleryWrapper: n,
      heroImage: s,
      secondaryGalleryItems: f,
      revealItems: r,
    } = b(a);
  if (!s) return () => {};
  const m = A(i),
    v = t ? { ...R(t), duration: 0.9, revertOnComplete: !1 } : null,
    g = [];
  let o = null;
  const y = I(a, { reduced: u, deferTextureImageHide: !0 }),
    L = () => {
      (o?.kill(), (o = null));
    },
    h = () => {
      for (const c of g.splice(0)) c.revert();
    },
    G = (c, S, W) => {
      S.forEach((C, E) => {
        c.add(
          w([C], { duration: 0.86, staggerEach: 0.045, revertOnComplete: !1, splitCollector: g }),
          E === 0 ? W : "<+=0.08",
        );
      });
    };
  return u
    ? (e.set([s, r, f], { opacity: 1 }),
      e.set(l, { scaleX: 1 }),
      t && e.set(t, { opacity: 1 }),
      m && e.set(i, { autoAlpha: 1 }),
      () => {
        y();
      })
    : (e.set(r, { opacity: 0, clearProps: "transform" }),
      e.set(l, { scaleX: 0, transformOrigin: "0% 50%" }),
      t && e.set(t, { opacity: 0 }),
      n && e.set(n, { opacity: 0 }),
      e.set([s, f], { opacity: 1 }),
      m && e.set(i, { autoAlpha: 1 }),
      (o = e.timeline({ defaults: { overwrite: "auto" }, delay: 0.12 })),
      o
        .to(n, { opacity: 1, duration: 0.72, ease: "power2.out" }, 0.04)
        .to(l, { scaleX: 1, duration: 0.9, ease: "power3.out", stagger: 0.045 }, 0.08),
      r.length > 0 && G(o, r, 0),
      t && v && o.add(w([t], v), 0.08),
      requestAnimationFrame(() => {
        window.dispatchEvent(new Event("scroll"));
      }),
      () => {
        (L(), h(), y());
      });
}
const D = document.querySelector("[data-work-detail-panel][data-work-detail-variant='page']");
D || console.warn("[work-detail] panel not found");
let d = null,
  p = () => {};
const P = () => {
    (p(), (p = () => {}), d?.destroy(), (d = null));
  },
  T = () => {
    D &&
      (k() || (d = O({ allowNestedScroll: !0, prevent: (a) => !!a.closest("[data-work-detail-panel]") })), (p = M()));
  };
T();
window.addEventListener(
  "pagehide",
  (a) => {
    a.persisted || P();
  },
  { once: !0 },
);

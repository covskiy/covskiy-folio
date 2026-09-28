import { g as e } from "./setup.ehf6vWB0.js";
import { c as Pe } from "./lenis.UMZrGmQz.js";
import { p as Me } from "./initScrollImageReveals.u9E5zVAx.js";
import { a as $, c as qe } from "./lineReveal.H_AATCsH.js";
import { c as te } from "./loadingLineRevealMotion.BK1HFXxq.js";
import { s as Le } from "./documentScrollLock.Bf2ZIqRA.js";
import { p as Te } from "./motion.C0Ky0Fmd.js";
import { g as ce, c as ue, a as Be, b as _e } from "./workDetailPanel.CqkmY_CQ.js";
const pe = (t, o, n) => t + (o - t) * n,
  _ = (t, o, n) => Math.min(n, Math.max(o, t));
function He(t, o) {
  if (o <= 0) return 0;
  const n = t / o,
    i = Math.sign(n) || 0,
    c = 0.5 * (1 - Math.exp(-Math.abs(n) * 0.95));
  return i * c;
}
const de = { velocityIdleThreshold: 0.35, positionInfluence: 0.08, maxDepthInfluence: 0.52 },
  Se = {
    visualLerp: 0.14,
    velocityFollow: 0.18,
    velocitySettle: 0.1,
    referenceVelocity: 13,
    cardTransformPerspective: 1e3,
    maxVelocityRotateY: 14,
    clampRotateY: 11,
    maxPositionRotateX: 3.5,
    maxPositionRotateY: 3.5,
    maxCenterZ: 52,
    maxEdgeRecessZ: 30,
    maxLeanZ: 22,
    clampZ: 48,
    maxScaleDelta: 0.016,
  },
  Ce = {
    visualLerp: 0.2,
    velocityFollow: 0.22,
    velocitySettle: 0.12,
    referenceVelocity: 10,
    cardTransformPerspective: 1e3,
    maxVelocityRotateY: 9,
    clampRotateY: 8,
    maxPositionRotateX: 2,
    maxPositionRotateY: 2.5,
    maxCenterZ: 28,
    maxEdgeRecessZ: 18,
    maxLeanZ: 12,
    clampZ: 26,
    maxScaleDelta: 0.01,
  };
function Ae(t) {
  const o = [];
  for (const n of t.querySelectorAll("[data-works-card]")) {
    const i = n.querySelector("[data-works-card-transform]");
    i && o.push({ root: n, transform: i, cachedLeft: 0, cachedWidth: 0, isNeutral: !0 });
  }
  return o;
}
function Xe({ section: t, lenis: o, virtualDrive: n }) {
  const i = t.querySelector("[data-works-viewport]"),
    c = t.querySelector("[data-works-track]");
  if (!i || !c) return () => {};
  let d = [],
    y = 0,
    C = 1,
    f = 0,
    h = 0,
    s = 0,
    x = 0,
    A = -9999,
    D = !0,
    H = window.matchMedia("(min-width: 768px)").matches,
    m = H ? Se : Ce;
  n.addDelta = (r) => {
    const l = _(f + r, 0, y);
    ((x += l - f), (f = l));
  };
  const M = () => {
      for (const r of d) ((r.cachedLeft = r.root.offsetLeft), (r.cachedWidth = r.root.offsetWidth));
    },
    b = () => {
      ((y = Math.max(0, c.scrollWidth - i.clientWidth)),
        (f = _(f, 0, y)),
        (h = _(h, 0, y)),
        (C = Math.max(i.offsetWidth * 0.5, 1)));
    },
    V = (r) => {
      c.style.transform = `translate3d(${-r}px,0,0)`;
    },
    X = () => {
      for (const r of d)
        (e.set(r.transform, {
          transformPerspective: m.cardTransformPerspective,
          transformOrigin: "50% 42%",
          force3D: !0,
          rotationX: 0,
          rotationY: 0,
          z: 0,
          scale: 1,
        }),
          (r.isNeutral = !0));
      D = !0;
    },
    K = (r) => {
      r.isNeutral ||
        (e.set(r.transform, { rotationY: 0, rotationX: 0, z: 0, scale: 1, force3D: !0 }), (r.isNeutral = !0));
    },
    Z = () => _(h, 0, y),
    v = (r) => {
      const l = m.referenceVelocity * 2,
        p = _(r, -l, l);
      (Math.abs(p) < de.velocityIdleThreshold ? (s = pe(s, 0, m.velocitySettle)) : (s = pe(s, p, m.velocityFollow)),
        (s = _(s, -l, l)),
        Math.abs(s) < 0.002 && (s = 0));
    },
    W = (r) => {
      const l = He(s, m.referenceVelocity),
        p = Math.abs(l);
      if (p < 0.001) {
        if (!D) {
          for (const u of d) K(u);
          D = !0;
        }
        return;
      }
      D = !1;
      for (const u of d) {
        const R = u.cachedLeft - r + u.cachedWidth * 0.5 - C,
          g = _(R / C, -1, 1),
          L = Math.abs(g),
          w = Math.min(p * (1 + de.positionInfluence * L), de.maxDepthInfluence);
        (e.set(u.transform, {
          rotationY: _(l * m.maxVelocityRotateY + g * m.maxPositionRotateY * w, -m.clampRotateY, m.clampRotateY),
          rotationX: _(g * m.maxPositionRotateX * w, -m.maxPositionRotateX, m.maxPositionRotateX),
          z: _(w * ((1 - L) * m.maxCenterZ - L * m.maxEdgeRecessZ) + l * m.maxLeanZ, -m.clampZ, m.clampZ),
          scale: 1 + w * m.maxScaleDelta,
          force3D: !0,
        }),
          (u.isNeutral = !1));
      }
    };
  let T = -1;
  const G = () => {
    T === -1 &&
      (T = requestAnimationFrame(() => {
        ((T = -1),
          (H = window.matchMedia("(min-width: 768px)").matches),
          (m = H ? Se : Ce),
          b(),
          (d = Ae(t)),
          M(),
          X(),
          (A = -9999));
      }));
  };
  let q = !1;
  const N = () => {
      (b(), (d = Ae(t)), M(), X(), q ? (A = -9999) : ((f = 0), (h = 0), V(0), (q = !0)), (D = !0));
    },
    ae = () => {
      h = pe(h, f, m.visualLerp);
      const r = Z();
      (Math.abs(r - A) > 0.01 && (V(r), (A = r)), v(x), (x = 0), W(r));
    },
    z = () => {
      (N(), o.start());
    };
  z();
  let j = requestAnimationFrame(() => {
    (z(), (j = -1));
  });
  window.addEventListener("load", z, { once: !0 });
  const a = typeof ResizeObserver < "u" ? new ResizeObserver(G) : null;
  return (
    a?.observe(c),
    a?.observe(i),
    window.addEventListener("resize", G, { passive: !0 }),
    e.ticker.add(ae),
    () => {
      (e.ticker.remove(ae),
        window.removeEventListener("resize", G),
        a?.disconnect(),
        j !== -1 && cancelAnimationFrame(j),
        T !== -1 && cancelAnimationFrame(T),
        c.style.removeProperty("transform"));
      for (const r of d) e.set(r.transform, { clearProps: "transform" });
    }
  );
}
const ee = "is-work-detail-open",
  ie = 0.45,
  fe = 0.9,
  Ge = ie + 0.25,
  xe = 0.55,
  Ve = 0.9,
  Ne = 0.2,
  Ye = 0.55;
function ye(t) {
  for (const o of t) o instanceof HTMLElement && o.classList.remove("opacity-0", "md:opacity-0");
}
function De(t) {
  const o = t.querySelectorAll("[data-reveal-line]"),
    n = t.querySelector("[data-reveal-image-overlay]"),
    i = t.querySelector("[data-reveal-image]");
  ye(o);
  for (const c of o) {
    const d = [...c.querySelectorAll("[data-line], .line")];
    (e.killTweensOf(c), e.killTweensOf(d), e.set(d, { yPercent: 0, opacity: 1, clearProps: "transform,willChange" }));
  }
  (e.set(o, { opacity: 1, clearProps: "opacity,transform" }),
    n && (e.set(n, { opacity: 0, visibility: "hidden" }), (n.style.clipPath = "inset(0 100% 0 0)")),
    i &&
      (i.classList.remove("opacity-0", "md:opacity-0"),
      e.set(i, { opacity: 1, xPercent: 0, clearProps: "clipPath,transform" }),
      i.style.removeProperty("clip-path")));
}
function se(t, o) {
  const n = t;
  ((n.inert = !o), t.setAttribute("aria-hidden", o ? "false" : "true"));
}
function me() {
  requestAnimationFrame(() => {
    window.dispatchEvent(new Event("scroll"));
  });
}
function he(t, o) {
  const n = document.createElement("img");
  return (
    (n.src = t.currentSrc || t.src),
    (n.alt = ""),
    (n.decoding = "async"),
    Object.assign(n.style, {
      position: "fixed",
      left: `${o.left}px`,
      top: `${o.top}px`,
      width: `${o.width}px`,
      height: `${o.height}px`,
      objectFit: "cover",
      pointerEvents: "none",
      zIndex: "60",
    }),
    document.body.appendChild(n),
    n
  );
}
function le(t) {
  return { left: t.left, top: t.top, width: t.width, height: t.height };
}
function Ee(t) {
  return t.currentSrc || t.src;
}
function Fe(t, o) {
  return Ee(t) === Ee(o);
}
function Ke(t) {
  if (!t) return 0;
  const o = getComputedStyle(t).transform;
  return !o || o === "none" ? 0 : new DOMMatrixReadOnly(o).m42;
}
function Ie(t, o) {
  const n = Math.max(t.top, o.top),
    i = Math.min(t.bottom, o.bottom);
  return Math.max(0, i - n) / Math.max(t.height, 1);
}
function Ze(t, o, n) {
  let i = null;
  for (const c of t.querySelectorAll("[data-gallery-item]")) {
    const d = c.querySelector("img[data-gallery-texture]");
    if (!d || d === n) continue;
    const y = c.getBoundingClientRect(),
      C = Ie(y, o);
    C <= 0 || ((!i || C > i.ratio) && (i = { image: d, rect: y, ratio: C }));
  }
  return i;
}
function ze(t) {
  const o = t.startsWith("#") ? t : new URL(t, window.location.href).hash,
    n = o.replace(/^#work-/, "");
  return n === "" || n === o ? null : n;
}
function je(t) {
  if (!t) return null;
  const o = t.querySelector("[data-works-card-image]"),
    n = o?.querySelector("img");
  return !o || !n ? null : { card: t, sourceImage: n, sourceWrapper: o };
}
function Ue({ section: t, lenis: o, usesVirtualDrive: n, reduced: i }) {
  const c = t.querySelector("[data-works-stage]"),
    d = [...document.querySelectorAll("[data-work-detail-panel]")];
  if (!c || d.length === 0) return () => {};
  const y = new Map();
  for (const a of d) {
    const r = a.dataset.workDetailId;
    r && (y.set(r, a), se(a, !1));
  }
  const C = (a) => {
    const l = [...t.querySelectorAll("[data-works-card]")].filter((p) => p.dataset.worksProjectId === a)[0] ?? null;
    return je(l);
  };
  let f = null,
    h = !1,
    s = null,
    x = null,
    A = null;
  const D = [],
    H = n,
    m = () => {
      H && o?.stop();
    },
    M = () => {
      H && o?.start();
    },
    b = () => {
      (s?.kill(), (s = null), x?.remove(), (x = null));
    },
    V = () => {
      for (const a of D.splice(0)) a.revert();
    },
    X = () => {
      (A?.(), (A = null));
    },
    K = (a, r, l) => {
      r.forEach((p, u) => {
        a.add(
          $([p], { duration: 0.86, staggerEach: 0.045, revertOnComplete: !1, splitCollector: D }),
          u === 0 ? l : "<+=0.08",
        );
      });
    },
    Z = (a, r, l) => {
      [...r].reverse().forEach((p, u) => {
        a.add(qe([p], { duration: 0.42, ease: "power2.in", splitCollector: D }), u === 0 ? l : "<+=0.025");
      });
    },
    v = (a) => {
      (X(), (A = Be(a, { reduced: i })));
    },
    W = (a) => {
      (se(a, !1), me(), e.set(a, { autoAlpha: 0, pointerEvents: "none", clearProps: "transform" }));
    },
    T = (a) => {
      (se(a, !0), me(), (a.scrollTop = 0), e.set(a, { autoAlpha: 0, pointerEvents: "auto" }));
    },
    G = (a) => {
      (se(a, !1), me());
    },
    q = (a) => {
      if (h || f) return;
      const r = a.dataset.worksProjectId,
        l = r ? y.get(r) : null,
        p = a.querySelector("[data-works-card-image]"),
        u = p?.querySelector("img");
      if (!l || !p || !u) return;
      const {
        backControl: R,
        dividerLines: g,
        galleryCanvas: L,
        heroImage: w,
        secondaryGalleryItems: k,
        revealItems: E,
      } = ce(l);
      if (!w) return;
      const S = ue(L),
        I = R ? { ...te(R), duration: 0.9, revertOnComplete: !1 } : null,
        O = u.getBoundingClientRect(),
        P = w.getBoundingClientRect();
      if (
        ((h = !0),
        (f = { card: a, panel: l, sourceImage: u, sourceWrapper: p, detailHeroRect: le(P) }),
        t.classList.add(ee),
        m(),
        b(),
        V(),
        T(l),
        e.set(E, { opacity: 0, clearProps: "transform" }),
        e.set(g, { scaleX: 0, transformOrigin: "0% 50%" }),
        R && e.set(R, { opacity: 0 }),
        S && e.set(L, { autoAlpha: 0 }),
        e.set(w, { opacity: 0 }),
        e.set(k, { opacity: 0 }),
        i)
      ) {
        (e.set(l, { autoAlpha: 1 }),
          e.set(c, { autoAlpha: 0 }),
          e.set([w, E, k], { opacity: 1 }),
          e.set(g, { scaleX: 1 }),
          R && e.set(R, { opacity: 1 }),
          S && e.set(L, { autoAlpha: 1 }),
          (h = !1));
        return;
      }
      const B = he(u, le(O));
      ((x = B),
        e.set(p, { opacity: 0 }),
        v(l),
        (s = e.timeline({
          defaults: { overwrite: "auto" },
          onComplete: () => {
            (B.remove(), (x = null), e.set(w, { opacity: S ? 0 : 1 }), S && e.set(L, { autoAlpha: 1 }), (h = !1));
          },
        })),
        s
          .to(c, { autoAlpha: 0, duration: 0.55, ease: "power2.out" }, 0)
          .to(l, { autoAlpha: 1, duration: 0.55, ease: "power2.out" }, 0)
          .to(
            B,
            { left: P.left, top: P.top, width: P.width, height: P.height, duration: 1.15, ease: "expo.inOut" },
            0.08,
          )
          .to(k, { opacity: 1, duration: 0.5, ease: "power2.out", stagger: 0.045 }, 1.24)
          .set(w, { opacity: 1 }, 1.18)
          .to(B, { opacity: 0, duration: 0.18, ease: "power2.out" }, 1.2)
          .to(g, { scaleX: 1, duration: 0.9, ease: "power3.out", stagger: 0.045 }, 0.78),
        E.length > 0 && K(s, E, 0.62),
        R && I && s.add($([R], I), 0.72),
        S && (s.to(L, { autoAlpha: 1, duration: 0.22, ease: "power2.out" }, 1.18), s.set(w, { opacity: 0 }, 1.42)));
    },
    N = () => {
      if (!f || h) return;
      const { panel: a, sourceImage: r, sourceWrapper: l, detailHeroRect: p } = f,
        {
          backControl: u,
          dividerLines: R,
          galleryCanvas: g,
          galleryWrapper: L,
          heroFigure: w,
          heroImage: k,
          secondaryGalleryItems: E,
          revealItems: S,
        } = ce(a),
        I = ue(g),
        O = _e(u);
      if (!k) {
        (W(a),
          e.set(c, { autoAlpha: 1 }),
          e.set(l, { opacity: 1 }),
          e.set(E, { opacity: 1 }),
          e.set(R, { scaleX: 1 }),
          u && e.set(u, { opacity: 1 }),
          (f = null),
          t.classList.remove(ee),
          M());
        return;
      }
      if (((h = !0), b(), i)) {
        (W(a),
          e.set(c, { autoAlpha: 1 }),
          e.set(l, { opacity: 1 }),
          e.set(E, { opacity: 1 }),
          e.set(R, { scaleX: 1 }),
          u && e.set(u, { opacity: 1 }),
          (f = null),
          t.classList.remove(ee),
          M(),
          (h = !1));
        return;
      }
      const P = r.getBoundingClientRect(),
        B = a.querySelector("[data-lenis-gallery-content]"),
        ke = Math.abs(Ke(B)) > 2,
        re = L?.getBoundingClientRect() ?? null,
        ne = w?.getBoundingClientRect() ?? null,
        We = ne && re ? Ie(ne, re) : 0,
        J = re ? Ze(a, re, k) : null,
        U =
          ne && (!ke || We >= 0.35)
            ? { image: k, isHero: !0, rect: ne }
            : J && J.ratio >= 0.5
              ? { image: J.image, isHero: Fe(J.image, k), rect: J.rect }
              : null,
        Y = U ? he(U.image, le(U.rect)) : ke ? null : he(k, p);
      x = Y;
      const Oe = S.length > 0 ? 0.42 + Math.max(0, S.length - 1) * 0.025 : 0,
        F = Math.max(Oe, O ? 0.58 : 0) + 0.12;
      (Y && e.set(k, { opacity: 0 }),
        e.set(l, { opacity: 0 }),
        (s = e.timeline({
          defaults: { overwrite: "auto" },
          onComplete: () => {
            (Y?.remove(),
              (x = null),
              X(),
              W(a),
              e.set(c, { autoAlpha: 1 }),
              e.set(l, { clearProps: "opacity" }),
              e.set(k, { opacity: 1, clearProps: "opacity" }),
              u && (e.set(u, { opacity: 1 }), O && e.set(O, { clearProps: "transform,willChange" })),
              I && e.set(g, { autoAlpha: 0 }),
              e.set(E, { opacity: 1, clearProps: "opacity" }),
              e.set(R, { scaleX: 1, clearProps: "transform" }),
              V(),
              (f = null),
              t.classList.remove(ee),
              M(),
              (h = !1));
          },
        })),
        s
          .to(E, { opacity: 0, duration: 0.3, ease: "power2.in", stagger: { each: 0.025, from: "end" } }, 0)
          .to(R, { scaleX: 0, duration: 0.32, ease: "power2.in", stagger: { each: 0.035, from: "end" } }, 0)
          .to(c, { autoAlpha: 1, duration: 0.45, ease: "power2.out" }, F),
        s.call(G, [a], F + Ye),
        S.length > 0 && Z(s, S, 0),
        u &&
          O &&
          s
            .set(O, { willChange: "transform", force3D: !0 }, 0)
            .to(O, { yPercent: 102, duration: 0.58, ease: "power3.inOut", force3D: !0 }, 0)
            .set(u, { opacity: 0 }, 0.58),
        s.to(
          l,
          { opacity: 1, duration: U?.isHero ? 0.12 : Y ? 0.24 : 0.45, ease: "power2.out" },
          U?.isHero ? F + 0.96 : Y ? F + 0.84 : F,
        ),
        I && s.to(g, { autoAlpha: 0, duration: 0.28, ease: "power2.in" }, 0),
        Y &&
          (s.to(Y, { left: P.left, top: P.top, width: P.width, height: P.height, duration: 1, ease: "expo.inOut" }, F),
          U?.isHero || s.to(Y, { opacity: 0, duration: 0.22, ease: "power2.out" }, F + 0.86)),
        s.to(a, { autoAlpha: 0, duration: 0.45, ease: "power2.out" }, F + 0.55));
    },
    ae = (a) => {
      if (h) return;
      const r = ze(a),
        l = r ? y.get(r) : null,
        p = r ? C(r) : null;
      if (!r || !l || !p) return;
      if (!f) {
        q(p.card);
        return;
      }
      if (l === f.panel) return;
      const u = f,
        R = u.panel,
        {
          backControl: g,
          dividerLines: L,
          galleryCanvas: w,
          heroImage: k,
          secondaryGalleryItems: E,
          revealItems: S,
        } = ce(l);
      if (!k) return;
      const I = ue(w),
        O = g ? { ...te(g), duration: 0.9, revertOnComplete: !1 } : null;
      ((h = !0), b(), X());
      const P = D.splice(0);
      if (
        (e.set(u.sourceWrapper, { clearProps: "opacity" }),
        e.set(p.sourceWrapper, { opacity: 0 }),
        T(l),
        e.set(S, { opacity: 0, clearProps: "transform" }),
        e.set(L, { scaleX: 0, transformOrigin: "0% 50%" }),
        g && e.set(g, { opacity: 0 }),
        I && e.set(w, { autoAlpha: 0 }),
        e.set(k, { opacity: I ? 0 : 1 }),
        e.set(E, { opacity: 0 }),
        (f = {
          card: p.card,
          panel: l,
          sourceImage: p.sourceImage,
          sourceWrapper: p.sourceWrapper,
          detailHeroRect: le(k.getBoundingClientRect()),
        }),
        i)
      ) {
        W(R);
        for (const B of P) B.revert();
        (e.set(l, { autoAlpha: 1, pointerEvents: "auto" }),
          e.set([k, S, E], { opacity: 1, y: 0 }),
          e.set(L, { scaleX: 1 }),
          g && e.set(g, { opacity: 1 }),
          I && e.set(w, { autoAlpha: 1 }),
          (h = !1));
        return;
      }
      (v(l),
        (s = e.timeline({
          defaults: { overwrite: "auto" },
          onComplete: () => {
            W(R);
            for (const B of P) B.revert();
            (e.set(k, { opacity: I ? 0 : 1 }), I && e.set(w, { autoAlpha: 1 }), (h = !1));
          },
        })),
        s
          .to(R, { autoAlpha: 0, duration: 0.42, ease: "power2.inOut" }, 0)
          .to(l, { autoAlpha: 1, duration: 0.5, ease: "power2.out" }, 0.18)
          .to(E, { opacity: 1, duration: 0.45, ease: "power2.out", stagger: 0.04 }, 0.48)
          .to(L, { scaleX: 1, duration: 0.82, ease: "power3.out", stagger: 0.04 }, 0.36),
        S.length > 0 && K(s, S, 0.24),
        g && O && s.add($([g], O), 0.3),
        I && s.to(w, { autoAlpha: 1, duration: 0.24, ease: "power2.out" }, 0.44));
    },
    z = (a) => {
      const r = a.target;
      if (!(r instanceof Element)) return;
      const l = r.closest("[data-work-detail-next-link]");
      if (l) {
        (a.preventDefault(), ae(l.getAttribute("href") ?? ""));
        return;
      }
      if (r.closest("[data-work-detail-close]")) {
        (a.preventDefault(), N());
        return;
      }
      const p = r.closest("[data-works-card-link]");
      if (!p || a.metaKey || a.ctrlKey || a.shiftKey || a.altKey) return;
      const u = p.closest("[data-works-card]");
      u && (a.preventDefault(), q(u));
    },
    j = (a) => {
      a.key === "Escape" && N();
    };
  return (
    document.addEventListener("click", z),
    window.addEventListener("keydown", j),
    () => {
      (document.removeEventListener("click", z),
        window.removeEventListener("keydown", j),
        b(),
        X(),
        V(),
        f && (W(f.panel), e.set(f.sourceWrapper, { opacity: 1, clearProps: "opacity" }), (f = null), M()),
        t.classList.remove(ee),
        e.set(c, { autoAlpha: 1, clearProps: "opacity,visibility" }));
      for (const a of d) W(a);
    }
  );
}
function ve(t) {
  const o = document.querySelector("[data-section='works-all']");
  if (!o) return () => {};
  const n = [],
    i = Te(),
    c = t?.lenis ?? null;
  c && t?.virtualDrive && n.push(Xe({ section: o, lenis: c, virtualDrive: t.virtualDrive }));
  const d = o.querySelector("[data-animate='works-title']"),
    y = o.querySelector("[data-animate='works-count']"),
    C = [d, y].filter((s) => !!s),
    f = o.querySelectorAll("[data-works-card-inner]"),
    h = o.querySelectorAll("[data-works-card]");
  if (i) {
    (ye(C), e.set(C, { opacity: 1, clearProps: "opacity" }), e.set(f, { opacity: 1, y: 0 }));
    for (const s of h) De(s);
  } else {
    const s = [],
      x = { duration: fe, splitCollector: s },
      A = [];
    let D = null,
      H = null;
    const m = [],
      M = [],
      b = [],
      V = () => {
        h.forEach((v, W) => {
          const T = v.querySelector("[data-reveal-image-overlay]"),
            G = v.querySelector("[data-reveal-image]"),
            q = [...v.querySelectorAll("[data-reveal-line]")];
          ((!T || !G) && q.length === 0) ||
            M.push(
              e.delayedCall(W * Ne, () => {
                const N = e.timeline({ onComplete: () => De(v) });
                (T && G && N.add(Me(T, G), 0),
                  q.length > 0 && N.add($(q, { ...te(q[0]), parallelBlocks: !0, duration: Ve, splitCollector: b }), 0),
                  m.push(N));
              }),
            );
        });
      },
      X = () => {
        (ye(C), e.set(C, { clearProps: "opacity" }));
      },
      K = !!d?.matches("[data-reveal-line]"),
      Z = !!y?.matches("[data-reveal-line]");
    if (
      (A.push(
        e.delayedCall(ie, () => {
          K && d && (D = $([d], { ...te(d), ...x }));
        }),
      ),
      A.push(e.delayedCall(Ge, V)),
      Z &&
        y &&
        A.push(
          e.delayedCall(ie + xe, () => {
            H = $([y], { ...te(y), ...x });
          }),
        ),
      K || Z)
    ) {
      const v = ie + (Z ? xe + fe : fe);
      A.push(e.delayedCall(v, X));
    }
    (n.push(() => {
      for (const v of A) v.kill();
      (D?.kill(), H?.kill());
      for (const v of s) v.revert();
      s.length = 0;
    }),
      n.push(() => {
        for (const v of M) v.kill();
        for (const v of m) v.kill();
        for (const v of b) v.revert();
        b.length = 0;
      }));
  }
  if ((c || (Le(!0), n.push(() => Le(!1))), !t?.virtualDrive && i)) {
    const s = o.querySelector("[data-works-viewport]");
    s &&
      (s.classList.add("overflow-x-auto", "overflow-y-hidden", "[scrollbar-width:none]"),
      n.push(() => {
        s.classList.remove("overflow-x-auto", "overflow-y-hidden", "[scrollbar-width:none]");
      }));
  }
  return (
    n.push(Ue({ section: o, lenis: c, usesVirtualDrive: !!t?.virtualDrive, reduced: i })),
    () => {
      for (const s of n) s();
    }
  );
}
function $e() {
  return { addDelta: () => {} };
}
const ge = document.querySelector("[data-section='works-all']");
ge || console.warn("[works] section not found");
const we = window.matchMedia("(min-width: 768px)");
let Q = null,
  oe = () => {};
const be = () => {
    (oe(), (oe = () => {}), Q?.destroy(), (Q = null));
  },
  Qe = () => {
    if (!ge) return;
    const t = $e();
    ((Q = Pe({
      eventsTarget: window,
      lockDocumentScroll: !0,
      lerp: 0.09,
      virtualScroll: ({ deltaX: o, deltaY: n, event: i }) => {
        const c = i.target;
        if (
          document.querySelector("[data-work-detail-panel][aria-hidden='false']") ||
          (c instanceof Element && c.closest("[data-work-detail-panel]"))
        )
          return !1;
        const y = Math.abs(n) > Math.abs(o) ? n : o;
        return (y !== 0 && t.addDelta(y * 1.05), !1);
      },
    })),
      (oe = ve({ lenis: Q.getLenis(), virtualDrive: t })));
  },
  Re = () => {
    if ((be(), !!ge)) {
      if (Te()) {
        oe = ve();
        return;
      }
      if (we.matches) {
        Qe();
        return;
      }
      ((Q = Pe({ allowNestedScroll: !0, prevent: (t) => !!t.closest("[data-work-detail-panel]") })),
        (oe = ve({ lenis: Q.getLenis() })));
    }
  };
Re();
we.addEventListener("change", Re);
window.addEventListener(
  "pagehide",
  (t) => {
    t.persisted || (we.removeEventListener("change", Re), be());
  },
  { once: !0 },
);

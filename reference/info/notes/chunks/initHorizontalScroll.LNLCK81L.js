import { p as F } from "./motion.C0Ky0Fmd.js";
import { s as E } from "./safeRefresh.B6s9ntyA.js";
import { g as c, S as b } from "./setup.ehf6vWB0.js";
import { r as J, c as K } from "./horizontalScrollContainer.CTQOhTfX.js";
const Z = 249,
  ee = 140,
  te = 85,
  re = 152,
  oe = 1.6,
  A = 8;
function fe(e) {
  const t = e.querySelector("[data-horizontal-pin]"),
    r = e.querySelector("[data-horizontal-track]");
  if (!t || !r) return () => {};
  const o = c.matchMedia(),
    l = c.timeline({ defaults: { ease: "none" } }),
    w = window.matchMedia("(min-width: 768px)");
  let m,
    y = !1;
  return (
    J(l),
    o.add("(min-width: 768px)", () => {
      const n = r.querySelector("[data-more-work-section]"),
        i = n?.querySelector("[data-more-work-rect]"),
        u = n?.querySelector("[data-more-work-more]"),
        a = n?.querySelector("[data-more-work-work]"),
        f = () => {
          (I(n), c.set([r, i, u, a].filter(Boolean), { clearProps: "transform" }));
        },
        g = () => {
          (f(),
            requestAnimationFrame(() => {
              (f(), requestAnimationFrame(f));
            }));
        };
      let d;
      const s = l;
      let T = !0;
      const x = () => {
        const P = d?.progress ?? m;
        (d?.kill(!0, !0), s.clear(), f());
        const v = se(t),
          h = Math.max(0, r.scrollWidth - v.width);
        if (!F() && n && i && u && a) {
          const k = -n.offsetLeft + (v.width - n.offsetWidth) / 2,
            p = Math.max(0, -k),
            Q = Math.max(0, h - p),
            M = v.height,
            U = h + M,
            L = G(i, { width: Z, height: ee }),
            W = V(L, v),
            O = (L.width / 2) * W,
            R = $(oe),
            _ = R,
            q = -R,
            D =
              ce({ mwRect: i, mwMore: u, mwWork: a, coverScale: W, textOffset: O, moreInitialX: _, workStaggerX: q }) /
              2,
            C = _ + D,
            Y = -O + D,
            H = q + D,
            j = O + D;
          (c.set(i, { scale: 0, transformOrigin: "center center", force3D: !0 }),
            c.set(u, { x: C, force3D: !0 }),
            c.set(a, { x: H, force3D: !0 }),
            s.fromTo(r, { x: 0 }, { x: k, duration: p }),
            s.addLabel("mwPause"),
            s.fromTo(i, { scale: 0 }, { scale: W, force3D: !0, duration: M }, "mwPause"),
            s.fromTo(u, { x: C }, { x: Y, force3D: !0, duration: M }, "mwPause"),
            s.fromTo(a, { x: H }, { x: j, force3D: !0, duration: M }, "mwPause"),
            s.fromTo(r, { x: k }, { x: -h, duration: Q }),
            (d = b.create({
              trigger: t,
              animation: s,
              start: "top top",
              end: `+=${U}`,
              pin: !0,
              scrub: !0,
              anticipatePin: 1,
              invalidateOnRefresh: !0,
              fastScrollEnd: !0,
              preventOverlaps: !0,
              refreshPriority: 1,
            })));
        } else
          (s.fromTo(r, { x: 0 }, { x: -h }),
            (d = b.create({
              trigger: t,
              animation: s,
              start: "top top",
              end: `+=${h}`,
              pin: !0,
              scrub: !0,
              anticipatePin: 1,
              invalidateOnRefresh: !0,
              fastScrollEnd: !0,
              preventOverlaps: !0,
              refreshPriority: 1,
            })));
        typeof P == "number" && d && ie(d, P);
      };
      (x(),
        document.fonts.ready.then(() => {
          T && (x(), E());
        }));
      const S = X(() => {
        T && (x(), E());
      }, 150);
      return (
        window.addEventListener("resize", S),
        () => {
          ((T = !1),
            S.cancel(),
            window.removeEventListener("resize", S),
            (m = d?.progress ?? m),
            d?.kill(!0, !0),
            s.clear(),
            g(),
            !y && !w.matches && (ne(m), E()));
        }
      );
    }),
    o.add("(max-width: 767px)", () => {
      const n = r.querySelector("[data-more-work-section]"),
        i = n?.querySelector("[data-more-work-mobile-rect]"),
        u = n?.querySelector("[data-more-work-more]"),
        a = n?.querySelector("[data-more-work-work]");
      if (!n || !i || !u || !a || F()) return;
      let f,
        g,
        d = !0;
      const s = () => {
          (I(n), c.set([i, u, a].filter(Boolean), { clearProps: "transform" }));
        },
        T = () => {
          (f?.kill(!0, !0), g?.kill(), s());
          const P = n.offsetHeight,
            v = G(i, { width: te, height: re }),
            h = V(v, { width: n.offsetWidth, height: n.offsetHeight }),
            k = (v.height / 2) * h;
          (c.set(i, { scale: 0, transformOrigin: "center center", force3D: !0 }),
            c.set([u, a], { x: 0, xPercent: -50, y: 0, force3D: !0 }));
          const p = c.timeline({ defaults: { ease: "none" } });
          (p.fromTo(i, { scale: 0 }, { scale: h, force3D: !0, duration: P }, 0),
            p.fromTo(u, { x: 0, xPercent: -50, y: 0 }, { x: 0, xPercent: -50, y: -k, force3D: !0, duration: P }, 0),
            p.fromTo(a, { x: 0, xPercent: -50, y: 0 }, { x: 0, xPercent: -50, y: k, force3D: !0, duration: P }, 0),
            (f = b.create({
              trigger: n,
              animation: p,
              start: "top top",
              end: `+=${P}`,
              pin: !0,
              pinSpacing: !0,
              scrub: !0,
              anticipatePin: 1,
              invalidateOnRefresh: !0,
              fastScrollEnd: !0,
              preventOverlaps: !0,
            })),
            (g = p));
        };
      T();
      const x = () => {
        m = B();
      };
      (x(), window.addEventListener("scroll", x, { passive: !0 }));
      const S = X(() => {
        d && (T(), E());
      }, 150);
      return (
        window.addEventListener("resize", S),
        () => {
          ((d = !1),
            S.cancel(),
            window.removeEventListener("resize", S),
            window.removeEventListener("scroll", x),
            (m = m ?? B()),
            f?.kill(!0, !0),
            g?.kill(),
            s());
        }
      );
    }),
    E(),
    () => {
      ((y = !0), o.revert(), l.kill(), K(), E());
    }
  );
}
function X(e, t) {
  let r;
  const o = () => {
    (clearTimeout(r), (r = setTimeout(e, t)));
  };
  return ((o.cancel = () => clearTimeout(r)), o);
}
function z(e, t, r) {
  return Math.min(r, Math.max(t, e));
}
function B() {
  const e = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  return z(window.scrollY / e, 0, 1);
}
function ne(e) {
  if (typeof e != "number") return;
  const t = z(e, 0, 1),
    r = () => {
      const o = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      window.scrollTo(0, o * t);
    };
  (r(),
    requestAnimationFrame(() => {
      (r(), requestAnimationFrame(r));
    }));
}
function ie(e, t) {
  const r = z(t, 0, 1),
    o = () => {
      const l = e.start + (e.end - e.start) * r;
      (e.scroll(l), e.update());
    };
  (o(),
    requestAnimationFrame(() => {
      (o(), requestAnimationFrame(o));
    }));
}
function I(e) {
  const t = e?.parentElement;
  !e ||
    !t?.classList.contains("pin-spacer") ||
    (t.parentElement?.insertBefore(e, t),
    t.remove(),
    c.set(e, {
      clearProps: "position,top,left,right,bottom,width,height,maxWidth,maxHeight,margin,padding,boxSizing,transform",
    }));
}
function N(e, t) {
  const r = document.createRange();
  r.selectNodeContents(e);
  const o = r.getBoundingClientRect();
  return t === "left" ? o.left : o.right;
}
function $(e) {
  const t = window.matchMedia("(min-width: 768px)").matches ? 144 : 39;
  return e * (window.innerWidth / t);
}
function G(e, t) {
  const r = window.getComputedStyle(e),
    o = e.offsetWidth || Number.parseFloat(r.width),
    l = e.offsetHeight || Number.parseFloat(r.height),
    w = $(1);
  return {
    width: Number.isFinite(o) && o > 0 ? o : t.width * w,
    height: Number.isFinite(l) && l > 0 ? l : t.height * w,
  };
}
function se(e) {
  const t = document.documentElement,
    r = e.clientWidth || t.clientWidth || window.innerWidth,
    o = e.clientHeight || t.clientHeight || window.innerHeight;
  return { width: r, height: o };
}
function V(e, t) {
  return Math.max((t.width + A) / e.width, (t.height + A) / e.height);
}
function ce({
  mwRect: e,
  mwMore: t,
  mwWork: r,
  coverScale: o,
  textOffset: l,
  moreInitialX: w,
  workStaggerX: m,
  progress: y = 0.35,
}) {
  const n = o * y,
    i = w + (-l - w) * y,
    u = m + (l - m) * y;
  (c.set(e, { scale: n, transformOrigin: "center center", force3D: !0 }),
    c.set(t, { x: i, force3D: !0 }),
    c.set(r, { x: u, force3D: !0 }));
  const a = e.getBoundingClientRect(),
    f = a.left - N(t, "right"),
    g = N(r, "left") - a.right;
  return f - g;
}
export { fe as i };

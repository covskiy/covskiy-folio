import { S as C, g as L } from "./setup.ehf6vWB0.js";
import { p as O } from "./motion.C0Ky0Fmd.js";
import { e as P } from "./documentScroll.C4Kpgcwa.js";
import { o as X } from "./documentScrollLock.Bf2ZIqRA.js";
var z = "1.3.23";
function M(t, e, i) {
  return Math.max(t, Math.min(e, i));
}
function Y(t, e, i) {
  return (1 - i) * t + i * e;
}
function A(t, e, i, s) {
  return Y(t, e, 1 - Math.exp(-i * s));
}
function V(t, e) {
  return ((t % e) + e) % e;
}
var B = class {
  isRunning = !1;
  value = 0;
  from = 0;
  to = 0;
  currentTime = 0;
  lerp;
  duration;
  easing;
  onUpdate;
  advance(t) {
    if (!this.isRunning) return;
    let e = !1;
    if (this.duration && this.easing) {
      this.currentTime += t;
      const i = M(0, this.currentTime / this.duration, 1);
      e = i >= 1;
      const s = e ? 1 : this.easing(i);
      this.value = this.from + (this.to - this.from) * s;
    } else
      this.lerp
        ? ((this.value = A(this.value, this.to, this.lerp * 60, t)),
          Math.round(this.value) === Math.round(this.to) && ((this.value = this.to), (e = !0)))
        : ((this.value = this.to), (e = !0));
    (e && this.stop(), this.onUpdate?.(this.value, e));
  }
  stop() {
    this.isRunning = !1;
  }
  fromTo(t, e, { lerp: i, duration: s, easing: o, onStart: h, onUpdate: c }) {
    ((this.from = this.value = t),
      (this.to = e),
      (this.lerp = i),
      (this.duration = s),
      (this.easing = o),
      (this.currentTime = 0),
      (this.isRunning = !0),
      h?.(),
      (this.onUpdate = c));
  }
};
function I(t, e) {
  let i;
  return function (...s) {
    (clearTimeout(i),
      (i = setTimeout(() => {
        ((i = void 0), t.apply(this, s));
      }, e)));
  };
}
var F = class {
    width = 0;
    height = 0;
    scrollHeight = 0;
    scrollWidth = 0;
    debouncedResize;
    wrapperResizeObserver;
    contentResizeObserver;
    constructor(t, e, { autoResize: i = !0, debounce: s = 250 } = {}) {
      ((this.wrapper = t),
        (this.content = e),
        i &&
          ((this.debouncedResize = I(this.resize, s)),
          this.wrapper instanceof Window
            ? window.addEventListener("resize", this.debouncedResize)
            : ((this.wrapperResizeObserver = new ResizeObserver(this.debouncedResize)),
              this.wrapperResizeObserver.observe(this.wrapper)),
          (this.contentResizeObserver = new ResizeObserver(this.debouncedResize)),
          this.contentResizeObserver.observe(this.content)),
        this.resize());
    }
    destroy() {
      (this.wrapperResizeObserver?.disconnect(),
        this.contentResizeObserver?.disconnect(),
        this.wrapper === window && this.debouncedResize && window.removeEventListener("resize", this.debouncedResize));
    }
    resize = () => {
      (this.onWrapperResize(), this.onContentResize());
    };
    onWrapperResize = () => {
      this.wrapper instanceof Window
        ? ((this.width = window.innerWidth), (this.height = window.innerHeight))
        : ((this.width = this.wrapper.clientWidth), (this.height = this.wrapper.clientHeight));
    };
    onContentResize = () => {
      this.wrapper instanceof Window
        ? ((this.scrollHeight = this.content.scrollHeight), (this.scrollWidth = this.content.scrollWidth))
        : ((this.scrollHeight = this.wrapper.scrollHeight), (this.scrollWidth = this.wrapper.scrollWidth));
    };
    get limit() {
      return { x: this.scrollWidth - this.width, y: this.scrollHeight - this.height };
    }
  },
  R = class {
    events = {};
    emit(t, ...e) {
      const i = this.events[t] || [];
      for (let s = 0, o = i.length; s < o; s++) i[s]?.(...e);
    }
    on(t, e) {
      return (
        this.events[t] ? this.events[t].push(e) : (this.events[t] = [e]),
        () => {
          this.events[t] = this.events[t]?.filter((i) => e !== i);
        }
      );
    }
    off(t, e) {
      this.events[t] = this.events[t]?.filter((i) => e !== i);
    }
    destroy() {
      this.events = {};
    }
  };
const U = 100 / 6,
  E = { passive: !1 };
function N(t, e) {
  return t === 1 ? U : t === 2 ? e : 1;
}
var q = class {
  touchStart = { x: 0, y: 0 };
  lastDelta = { x: 0, y: 0 };
  window = { width: 0, height: 0 };
  emitter = new R();
  constructor(t, e = { wheelMultiplier: 1, touchMultiplier: 1 }) {
    ((this.element = t),
      (this.options = e),
      window.addEventListener("resize", this.onWindowResize),
      this.onWindowResize(),
      this.element.addEventListener("wheel", this.onWheel, E),
      this.element.addEventListener("touchstart", this.onTouchStart, E),
      this.element.addEventListener("touchmove", this.onTouchMove, E),
      this.element.addEventListener("touchend", this.onTouchEnd, E));
  }
  on(t, e) {
    return this.emitter.on(t, e);
  }
  destroy() {
    (this.emitter.destroy(),
      window.removeEventListener("resize", this.onWindowResize),
      this.element.removeEventListener("wheel", this.onWheel, E),
      this.element.removeEventListener("touchstart", this.onTouchStart, E),
      this.element.removeEventListener("touchmove", this.onTouchMove, E),
      this.element.removeEventListener("touchend", this.onTouchEnd, E));
  }
  onTouchStart = (t) => {
    const { clientX: e, clientY: i } = t.targetTouches ? t.targetTouches[0] : t;
    ((this.touchStart.x = e),
      (this.touchStart.y = i),
      (this.lastDelta = { x: 0, y: 0 }),
      this.emitter.emit("scroll", { deltaX: 0, deltaY: 0, event: t }));
  };
  onTouchMove = (t) => {
    const { clientX: e, clientY: i } = t.targetTouches ? t.targetTouches[0] : t,
      s = -(e - this.touchStart.x) * this.options.touchMultiplier,
      o = -(i - this.touchStart.y) * this.options.touchMultiplier;
    ((this.touchStart.x = e),
      (this.touchStart.y = i),
      (this.lastDelta = { x: s, y: o }),
      this.emitter.emit("scroll", { deltaX: s, deltaY: o, event: t }));
  };
  onTouchEnd = (t) => {
    this.emitter.emit("scroll", { deltaX: this.lastDelta.x, deltaY: this.lastDelta.y, event: t });
  };
  onWheel = (t) => {
    let { deltaX: e, deltaY: i, deltaMode: s } = t;
    const o = N(s, this.window.width),
      h = N(s, this.window.height);
    ((e *= o),
      (i *= h),
      (e *= this.options.wheelMultiplier),
      (i *= this.options.wheelMultiplier),
      this.emitter.emit("scroll", { deltaX: e, deltaY: i, event: t }));
  };
  onWindowResize = () => {
    this.window = { width: window.innerWidth, height: window.innerHeight };
  };
};
const k = (t) => Math.min(1, 1.001 - 2 ** (-10 * t));
var W = class {
  _isScrolling = !1;
  _isStopped = !1;
  _isLocked = !1;
  _preventNextNativeScrollEvent = !1;
  _resetVelocityTimeout = null;
  _rafId = null;
  isTouching;
  time = 0;
  userData = {};
  lastVelocity = 0;
  velocity = 0;
  direction = 0;
  options;
  targetScroll;
  animatedScroll;
  animate = new B();
  emitter = new R();
  dimensions;
  virtualScroll;
  constructor({
    wrapper: t = window,
    content: e = document.documentElement,
    eventsTarget: i = t,
    smoothWheel: s = !0,
    syncTouch: o = !1,
    syncTouchLerp: h = 0.075,
    touchInertiaExponent: c = 1.7,
    duration: u,
    easing: a,
    lerp: d = 0.1,
    infinite: p = !1,
    orientation: n = "vertical",
    gestureOrientation: r = n === "horizontal" ? "both" : "vertical",
    touchMultiplier: f = 1,
    wheelMultiplier: l = 1,
    autoResize: m = !0,
    prevent: v,
    virtualScroll: S,
    overscroll: w = !0,
    autoRaf: g = !1,
    anchors: y = !1,
    autoToggle: b = !1,
    allowNestedScroll: T = !1,
    __experimental__naiveDimensions: _ = !1,
    naiveDimensions: D = _,
    stopInertiaOnNavigate: x = !1,
  } = {}) {
    ((window.lenisVersion = z),
      window.lenis || (window.lenis = {}),
      (window.lenis.version = z),
      n === "horizontal" && (window.lenis.horizontal = !0),
      o === !0 && (window.lenis.touch = !0),
      (!t || t === document.documentElement) && (t = window),
      typeof u == "number" && typeof a != "function"
        ? (a = k)
        : typeof a == "function" && typeof u != "number" && (u = 1),
      (this.options = {
        wrapper: t,
        content: e,
        eventsTarget: i,
        smoothWheel: s,
        syncTouch: o,
        syncTouchLerp: h,
        touchInertiaExponent: c,
        duration: u,
        easing: a,
        lerp: d,
        infinite: p,
        gestureOrientation: r,
        orientation: n,
        touchMultiplier: f,
        wheelMultiplier: l,
        autoResize: m,
        prevent: v,
        virtualScroll: S,
        overscroll: w,
        autoRaf: g,
        anchors: y,
        autoToggle: b,
        allowNestedScroll: T,
        naiveDimensions: D,
        stopInertiaOnNavigate: x,
      }),
      (this.dimensions = new F(t, e, { autoResize: m })),
      this.updateClassName(),
      (this.targetScroll = this.animatedScroll = this.actualScroll),
      this.options.wrapper.addEventListener("scroll", this.onNativeScroll),
      this.options.wrapper.addEventListener("scrollend", this.onScrollEnd, { capture: !0 }),
      (this.options.anchors || this.options.stopInertiaOnNavigate) &&
        this.options.wrapper.addEventListener("click", this.onClick),
      this.options.wrapper.addEventListener("pointerdown", this.onPointerDown),
      (this.virtualScroll = new q(i, { touchMultiplier: f, wheelMultiplier: l })),
      this.virtualScroll.on("scroll", this.onVirtualScroll),
      this.options.autoToggle &&
        (this.checkOverflow(), this.rootElement.addEventListener("transitionend", this.onTransitionEnd)),
      this.options.autoRaf && (this._rafId = requestAnimationFrame(this.raf)));
  }
  destroy() {
    (this.emitter.destroy(),
      this.options.wrapper.removeEventListener("scroll", this.onNativeScroll),
      this.options.wrapper.removeEventListener("scrollend", this.onScrollEnd, { capture: !0 }),
      this.options.wrapper.removeEventListener("pointerdown", this.onPointerDown),
      (this.options.anchors || this.options.stopInertiaOnNavigate) &&
        this.options.wrapper.removeEventListener("click", this.onClick),
      this.virtualScroll.destroy(),
      this.dimensions.destroy(),
      this.cleanUpClassName(),
      this._rafId && cancelAnimationFrame(this._rafId));
  }
  on(t, e) {
    return this.emitter.on(t, e);
  }
  off(t, e) {
    return this.emitter.off(t, e);
  }
  onScrollEnd = (t) => {
    t instanceof CustomEvent || ((this.isScrolling === "smooth" || this.isScrolling === !1) && t.stopPropagation());
  };
  dispatchScrollendEvent = () => {
    this.options.wrapper.dispatchEvent(
      new CustomEvent("scrollend", { bubbles: this.options.wrapper === window, detail: { lenisScrollEnd: !0 } }),
    );
  };
  get overflow() {
    const t = this.isHorizontal ? "overflow-x" : "overflow-y";
    return getComputedStyle(this.rootElement)[t];
  }
  checkOverflow() {
    ["hidden", "clip"].includes(this.overflow) ? this.internalStop() : this.internalStart();
  }
  onTransitionEnd = (t) => {
    t.propertyName?.includes("overflow") && t.target === this.rootElement && this.checkOverflow();
  };
  setScroll(t) {
    this.isHorizontal
      ? this.options.wrapper.scrollTo({ left: t, behavior: "instant" })
      : this.options.wrapper.scrollTo({ top: t, behavior: "instant" });
  }
  onClick = (t) => {
    const e = t
        .composedPath()
        .filter((s) => s instanceof HTMLAnchorElement && s.href)
        .map((s) => new URL(s.href)),
      i = new URL(window.location.href);
    if (this.options.anchors) {
      const s = e.find((o) => i.host === o.host && i.pathname === o.pathname && o.hash);
      if (s) {
        const o = typeof this.options.anchors == "object" && this.options.anchors ? this.options.anchors : void 0,
          h = `#${s.hash.split("#")[1]}`;
        this.scrollTo(h, o);
        return;
      }
    }
    if (this.options.stopInertiaOnNavigate && e.some((s) => i.host === s.host && i.pathname !== s.pathname)) {
      this.reset();
      return;
    }
  };
  onPointerDown = (t) => {
    t.button === 1 && this.reset();
  };
  onVirtualScroll = (t) => {
    if (typeof this.options.virtualScroll == "function" && this.options.virtualScroll(t) === !1) return;
    const { deltaX: e, deltaY: i, event: s } = t;
    if ((this.emitter.emit("virtual-scroll", { deltaX: e, deltaY: i, event: s }), s.ctrlKey || s.lenisStopPropagation))
      return;
    const o = s.type.includes("touch"),
      h = s.type.includes("wheel");
    this.isTouching = s.type === "touchstart" || s.type === "touchmove";
    const c = e === 0 && i === 0;
    if (this.options.syncTouch && o && s.type === "touchstart" && c && !this.isStopped && !this.isLocked) {
      this.reset();
      return;
    }
    const u =
      (this.options.gestureOrientation === "vertical" && i === 0) ||
      (this.options.gestureOrientation === "horizontal" && e === 0);
    if (c || u) return;
    let a = s.composedPath();
    a = a.slice(0, a.indexOf(this.rootElement));
    const d = this.options.prevent,
      p = Math.abs(e) >= Math.abs(i) ? "horizontal" : "vertical";
    if (
      a.find(
        (l) =>
          l instanceof HTMLElement &&
          ((typeof d == "function" && d?.(l)) ||
            l.hasAttribute?.("data-lenis-prevent") ||
            (p === "vertical" && l.hasAttribute?.("data-lenis-prevent-vertical")) ||
            (p === "horizontal" && l.hasAttribute?.("data-lenis-prevent-horizontal")) ||
            (o && l.hasAttribute?.("data-lenis-prevent-touch")) ||
            (h && l.hasAttribute?.("data-lenis-prevent-wheel")) ||
            (this.options.allowNestedScroll && this.hasNestedScroll(l, { deltaX: e, deltaY: i }))),
      )
    )
      return;
    if (this.isStopped || this.isLocked) {
      s.cancelable && s.preventDefault();
      return;
    }
    if (!((this.options.syncTouch && o) || (this.options.smoothWheel && h))) {
      ((this.isScrolling = "native"), this.animate.stop(), (s.lenisStopPropagation = !0));
      return;
    }
    let n = i;
    (this.options.gestureOrientation === "both"
      ? (n = Math.abs(i) > Math.abs(e) ? i : e)
      : this.options.gestureOrientation === "horizontal" && (n = e),
      (!this.options.overscroll ||
        this.options.infinite ||
        (this.options.wrapper !== window &&
          this.limit > 0 &&
          ((this.animatedScroll > 0 && this.animatedScroll < this.limit) ||
            (this.animatedScroll === 0 && i > 0) ||
            (this.animatedScroll === this.limit && i < 0)))) &&
        (s.lenisStopPropagation = !0),
      s.cancelable && s.preventDefault());
    const r = o && this.options.syncTouch,
      f = o && s.type === "touchend";
    (f && (n = Math.sign(n) * Math.abs(this.velocity) ** this.options.touchInertiaExponent),
      this.scrollTo(this.targetScroll + n, {
        programmatic: !1,
        ...(r
          ? { lerp: f ? this.options.syncTouchLerp : 1 }
          : { lerp: this.options.lerp, duration: this.options.duration, easing: this.options.easing }),
      }));
  };
  resize() {
    (this.dimensions.resize(), (this.animatedScroll = this.targetScroll = this.actualScroll), this.emit());
  }
  emit() {
    this.emitter.emit("scroll", this);
  }
  onNativeScroll = () => {
    if (
      (this._resetVelocityTimeout !== null &&
        (clearTimeout(this._resetVelocityTimeout), (this._resetVelocityTimeout = null)),
      this._preventNextNativeScrollEvent)
    ) {
      this._preventNextNativeScrollEvent = !1;
      return;
    }
    if (this.isScrolling === !1 || this.isScrolling === "native") {
      const t = this.animatedScroll;
      ((this.animatedScroll = this.targetScroll = this.actualScroll),
        (this.lastVelocity = this.velocity),
        (this.velocity = this.animatedScroll - t),
        (this.direction = Math.sign(this.animatedScroll - t)),
        this.isStopped || (this.isScrolling = "native"),
        this.emit(),
        this.velocity !== 0 &&
          (this._resetVelocityTimeout = setTimeout(() => {
            ((this.lastVelocity = this.velocity), (this.velocity = 0), (this.isScrolling = !1), this.emit());
          }, 400)));
    }
  };
  reset() {
    ((this.isLocked = !1),
      (this.isScrolling = !1),
      (this.animatedScroll = this.targetScroll = this.actualScroll),
      (this.lastVelocity = this.velocity = 0),
      this.animate.stop());
  }
  start() {
    if (this.isStopped) {
      if (this.options.autoToggle) {
        this.rootElement.style.removeProperty("overflow");
        return;
      }
      this.internalStart();
    }
  }
  internalStart() {
    this.isStopped && (this.reset(), (this.isStopped = !1), this.emit());
  }
  stop() {
    if (!this.isStopped) {
      if (this.options.autoToggle) {
        this.rootElement.style.setProperty("overflow", "clip");
        return;
      }
      this.internalStop();
    }
  }
  internalStop() {
    this.isStopped || (this.reset(), (this.isStopped = !0), this.emit());
  }
  raf = (t) => {
    const e = t - (this.time || t);
    ((this.time = t),
      this.animate.advance(e * 0.001),
      this.options.autoRaf && (this._rafId = requestAnimationFrame(this.raf)));
  };
  scrollTo(
    t,
    {
      offset: e = 0,
      immediate: i = !1,
      lock: s = !1,
      programmatic: o = !0,
      lerp: h = o ? this.options.lerp : void 0,
      duration: c = o ? this.options.duration : void 0,
      easing: u = o ? this.options.easing : void 0,
      onStart: a,
      onComplete: d,
      force: p = !1,
      userData: n,
    } = {},
  ) {
    if ((this.isStopped || this.isLocked) && !p) return;
    let r = t,
      f = e;
    if (typeof r == "string" && ["top", "left", "start", "#"].includes(r)) r = 0;
    else if (typeof r == "string" && ["bottom", "right", "end"].includes(r)) r = this.limit;
    else {
      let l = null;
      if (
        (typeof r == "string"
          ? ((l = document.querySelector(r)),
            l || (r === "#top" ? (r = 0) : console.warn("Lenis: Target not found", r)))
          : r instanceof HTMLElement && r?.nodeType && (l = r),
        l)
      ) {
        if (this.options.wrapper !== window) {
          const y = this.rootElement.getBoundingClientRect();
          f -= this.isHorizontal ? y.left : y.top;
        }
        const m = l.getBoundingClientRect(),
          v = getComputedStyle(l),
          S = this.isHorizontal ? Number.parseFloat(v.scrollMarginLeft) : Number.parseFloat(v.scrollMarginTop),
          w = getComputedStyle(this.rootElement),
          g = this.isHorizontal ? Number.parseFloat(w.scrollPaddingLeft) : Number.parseFloat(w.scrollPaddingTop);
        r =
          (this.isHorizontal ? m.left : m.top) +
          this.animatedScroll -
          (Number.isNaN(S) ? 0 : S) -
          (Number.isNaN(g) ? 0 : g);
      }
    }
    if (typeof r == "number") {
      if (((r += f), this.options.infinite)) {
        if (o) {
          this.targetScroll = this.animatedScroll = this.scroll;
          const l = r - this.animatedScroll;
          l > this.limit / 2 ? (r -= this.limit) : l < -this.limit / 2 && (r += this.limit);
        }
      } else r = M(0, r, this.limit);
      if (r === this.targetScroll) {
        (a?.(this), d?.(this));
        return;
      }
      if (((this.userData = n ?? {}), i)) {
        ((this.animatedScroll = this.targetScroll = r),
          this.setScroll(this.scroll),
          this.reset(),
          this.preventNextNativeScrollEvent(),
          this.emit(),
          d?.(this),
          (this.userData = {}),
          requestAnimationFrame(() => {
            this.dispatchScrollendEvent();
          }));
        return;
      }
      (o || (this.targetScroll = r),
        typeof c == "number" && typeof u != "function"
          ? (u = k)
          : typeof u == "function" && typeof c != "number" && (c = 1),
        this.animate.fromTo(this.animatedScroll, r, {
          duration: c,
          easing: u,
          lerp: h,
          onStart: () => {
            (s && (this.isLocked = !0), (this.isScrolling = "smooth"), a?.(this));
          },
          onUpdate: (l, m) => {
            ((this.isScrolling = "smooth"),
              (this.lastVelocity = this.velocity),
              (this.velocity = l - this.animatedScroll),
              (this.direction = Math.sign(this.velocity)),
              (this.animatedScroll = l),
              this.setScroll(this.scroll),
              o && (this.targetScroll = l),
              m || this.emit(),
              m &&
                (this.reset(),
                this.emit(),
                d?.(this),
                (this.userData = {}),
                requestAnimationFrame(() => {
                  this.dispatchScrollendEvent();
                }),
                this.preventNextNativeScrollEvent()));
          },
        }));
    }
  }
  preventNextNativeScrollEvent() {
    ((this._preventNextNativeScrollEvent = !0),
      requestAnimationFrame(() => {
        this._preventNextNativeScrollEvent = !1;
      }));
  }
  hasNestedScroll(t, { deltaX: e, deltaY: i }) {
    const s = Date.now();
    t._lenis || (t._lenis = {});
    const o = t._lenis;
    let h, c, u, a, d, p, n, r, f, l;
    if (s - (o.time ?? 0) > 2e3) {
      o.time = Date.now();
      const T = window.getComputedStyle(t);
      if (
        ((o.computedStyle = T),
        (h = ["auto", "overlay", "scroll"].includes(T.overflowX)),
        (c = ["auto", "overlay", "scroll"].includes(T.overflowY)),
        (d = ["auto"].includes(T.overscrollBehaviorX)),
        (p = ["auto"].includes(T.overscrollBehaviorY)),
        (o.hasOverflowX = h),
        (o.hasOverflowY = c),
        !(h || c))
      )
        return !1;
      ((n = t.scrollWidth),
        (r = t.scrollHeight),
        (f = t.clientWidth),
        (l = t.clientHeight),
        (u = n > f),
        (a = r > l),
        (o.isScrollableX = u),
        (o.isScrollableY = a),
        (o.scrollWidth = n),
        (o.scrollHeight = r),
        (o.clientWidth = f),
        (o.clientHeight = l),
        (o.hasOverscrollBehaviorX = d),
        (o.hasOverscrollBehaviorY = p));
    } else
      ((u = o.isScrollableX),
        (a = o.isScrollableY),
        (h = o.hasOverflowX),
        (c = o.hasOverflowY),
        (n = o.scrollWidth),
        (r = o.scrollHeight),
        (f = o.clientWidth),
        (l = o.clientHeight),
        (d = o.hasOverscrollBehaviorX),
        (p = o.hasOverscrollBehaviorY));
    if (!((h && u) || (c && a))) return !1;
    const m = Math.abs(e) >= Math.abs(i) ? "horizontal" : "vertical";
    let v, S, w, g, y, b;
    if (m === "horizontal") ((v = Math.round(t.scrollLeft)), (S = n - f), (w = e), (g = h), (y = u), (b = d));
    else if (m === "vertical") ((v = Math.round(t.scrollTop)), (S = r - l), (w = i), (g = c), (y = a), (b = p));
    else return !1;
    return !b && (v >= S || v <= 0) ? !0 : (w > 0 ? v < S : v > 0) && g && y;
  }
  get rootElement() {
    return this.options.wrapper === window ? document.documentElement : this.options.wrapper;
  }
  get limit() {
    return this.options.naiveDimensions
      ? this.isHorizontal
        ? this.rootElement.scrollWidth - this.rootElement.clientWidth
        : this.rootElement.scrollHeight - this.rootElement.clientHeight
      : this.dimensions.limit[this.isHorizontal ? "x" : "y"];
  }
  get isHorizontal() {
    return this.options.orientation === "horizontal";
  }
  get actualScroll() {
    const t = this.options.wrapper;
    return this.isHorizontal ? (t.scrollX ?? t.scrollLeft) : (t.scrollY ?? t.scrollTop);
  }
  get scroll() {
    return this.options.infinite ? V(this.animatedScroll, this.limit) : this.animatedScroll;
  }
  get progress() {
    return this.limit === 0 ? 1 : this.scroll / this.limit;
  }
  get isScrolling() {
    return this._isScrolling;
  }
  set isScrolling(t) {
    this._isScrolling !== t && ((this._isScrolling = t), this.updateClassName());
  }
  get isStopped() {
    return this._isStopped;
  }
  set isStopped(t) {
    this._isStopped !== t && ((this._isStopped = t), this.updateClassName());
  }
  get isLocked() {
    return this._isLocked;
  }
  set isLocked(t) {
    this._isLocked !== t && ((this._isLocked = t), this.updateClassName());
  }
  get isSmooth() {
    return this.isScrolling === "smooth";
  }
  get className() {
    let t = "lenis";
    return (
      this.options.autoToggle && (t += " lenis-autoToggle"),
      this.isStopped && (t += " lenis-stopped"),
      this.isLocked && (t += " lenis-locked"),
      this.isScrolling && (t += " lenis-scrolling"),
      this.isScrolling === "smooth" && (t += " lenis-smooth"),
      t
    );
  }
  updateClassName() {
    (this.cleanUpClassName(),
      this.className.split(" ").forEach((t) => {
        this.rootElement.classList.add(t);
      }));
  }
  cleanUpClassName() {
    for (const t of Array.from(this.rootElement.classList))
      (t === "lenis" || t.startsWith("lenis-")) && this.rootElement.classList.remove(t);
  }
};
const H = (t) => {
  const e = (i) => {
    t.raf(i * 1e3);
  };
  return (L.ticker.add(e), () => L.ticker.remove(e));
};
function J(t) {
  if (O()) return { destroy: () => {}, setScrollLocked: () => {}, getLenis: () => null };
  const e = new W({
      autoRaf: !1,
      lerp: t?.lerp ?? 0.085,
      wheelMultiplier: t?.wheelMultiplier ?? 1.08,
      touchMultiplier: 1,
      orientation: t?.orientation ?? "vertical",
      wrapper: t?.wrapper,
      content: t?.content,
      gestureOrientation: t?.gestureOrientation ?? "both",
      eventsTarget: t?.eventsTarget,
      smoothWheel: !0,
      syncTouch: !0,
      naiveDimensions: t?.naiveDimensions ?? !1,
      virtualScroll: t?.virtualScroll,
      allowNestedScroll: t?.allowNestedScroll ?? !1,
      prevent: t?.prevent,
      overscroll: t?.overscroll ?? !0,
    }),
    i = e;
  i.isLocked = t?.startScrollLocked ?? !1;
  const s = t?.overscroll === !1,
    o = (n) => {
      const r = n ? "hidden" : "";
      ((document.documentElement.style.overflow = r),
        (document.body.style.overflow = r),
        n || s
          ? ((document.documentElement.style.overscrollBehavior = "none"),
            (document.body.style.overscrollBehavior = "none"))
          : (document.documentElement.style.removeProperty("overscroll-behavior"),
            document.body.style.removeProperty("overscroll-behavior")));
    },
    h = t?.lockDocumentScroll ?? !1;
  o(h || i.isLocked);
  const u =
      (t?.syncScrollTrigger ?? !0)
        ? e.on("scroll", () => {
            (C.update(), P());
          })
        : () => {},
    a = X((n) => {
      n ? e.stop() : i.isLocked || e.start();
    }),
    d = H(e);
  L.ticker.lagSmoothing(0);
  let p = !1;
  return {
    destroy: () => {
      p || ((p = !0), d(), u(), a(), o(!1), e.destroy());
    },
    setScrollLocked(n) {
      p || ((i.isLocked = n), o(h || n), n ? e.stop() : e.start());
    },
    getLenis: () => (p ? null : e),
  };
}
function Q(t) {
  if (O()) return { destroy: () => {}, setScrollLocked: () => {}, getLenis: () => null };
  const e = new W({
      autoRaf: !1,
      wrapper: t.wrapper,
      content: t.content,
      eventsTarget: t.eventsTarget ?? t.wrapper,
      orientation: "vertical",
      gestureOrientation: "vertical",
      naiveDimensions: !0,
      lerp: t.lerp ?? 0.085,
      wheelMultiplier: t.wheelMultiplier ?? 1.08,
      touchMultiplier: 1,
      smoothWheel: !0,
      syncTouch: !0,
      virtualScroll: t.virtualScroll,
      overscroll: t.overscroll ?? !0,
    }),
    i = H(e);
  let s = !1;
  return {
    destroy: () => {
      s || ((s = !0), i(), e.destroy());
    },
    setScrollLocked(o) {
      s || (o ? e.stop() : e.start());
    },
    getLenis: () => (s ? null : e),
  };
}
export { Q as a, J as c };

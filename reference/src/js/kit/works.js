import gsap from "gsap";
import { prefersReducedMotion, mobileScale } from "./motion.js";
import { revealLines, hideLines } from "./lines.js";
import { playImageReveal } from "./image-reveal.js";
import { initGalleryExperience, isDesktopGallery, readContentTranslateY } from "./gallery-webgl.js";

/** Страница Works: горизонтальная сетка карточек + оверлей-панели деталей.
    Поведение и параметры — из чанка works.astro (notes/chunks). */

// драйв трека: десктоп/мобайл наборы (из чанка works.astro: Se / Ce)
const DRIVE = {
  desktop: {
    visualLerp: 0.14,
    velocityFollow: 0.18,
    velocitySettle: 0.1,
    referenceVelocity: 13,
    perspective: 1000,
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
  mobile: {
    visualLerp: 0.2,
    velocityFollow: 0.22,
    velocitySettle: 0.12,
    referenceVelocity: 10,
    perspective: 1000,
    maxVelocityRotateY: 9,
    clampRotateY: 8,
    maxPositionRotateX: 2,
    maxPositionRotateY: 2.5,
    maxCenterZ: 28,
    maxEdgeRecessZ: 18,
    maxLeanZ: 12,
    clampZ: 26,
    maxScaleDelta: 0.01,
  },
};
const VELOCITY_IDLE = 0.35;
const POSITION_INFLUENCE = 0.08;
const MAX_DEPTH_INFLUENCE = 0.52;

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
// наклон от скорости: sign * 0.5 * (1 - exp(-|v/ref| * 0.95))
const leanOf = (v, ref) => {
  if (ref <= 0) return 0;
  const n = v / ref;
  return (Math.sign(n) || 0) * 0.5 * (1 - Math.exp(-Math.abs(n) * 0.95));
};

/** Виртуальный горизонтальный драйв трека + 3D-наклон карточек.
    В оригинале — Lenis virtualScroll; здесь колесо/трекпад → addDelta. */
function initTrackDrive(section) {
  const viewport = section.querySelector("[data-works-viewport]");
  const track = section.querySelector("[data-works-track]");
  if (!viewport || !track) return () => {};

  const cards = [...section.querySelectorAll("[data-works-card]")].map((root) => ({
    root,
    transform: root.querySelector("[data-works-card-transform]"),
    left: 0,
    width: 0,
    neutral: true,
  }));

  let max = 0;
  let pos = 0; // целевая позиция
  let visual = 0; // визуальная (lerp)
  let frameDelta = 0;
  let velocity = 0;
  let half = 1;
  let applied = -9999;
  let lean = 0;
  let cfg = DRIVE.desktop;
  const mq = window.matchMedia("(min-width: 768px)");
  const isDesktop = () => mq.matches && !prefersReducedMotion();

  const measure = () => {
    cfg = isDesktop() ? DRIVE.desktop : DRIVE.mobile;
    max = Math.max(0, track.scrollWidth - viewport.clientWidth);
    pos = clamp(pos, 0, max);
    visual = clamp(visual, 0, max);
    half = Math.max(viewport.offsetWidth * 0.5, 1);
    for (const c of cards) {
      c.left = c.root.offsetLeft;
      c.width = c.root.offsetWidth;
    }
  };
  const applyTrack = () => {
    track.style.transform = `translate3d(${-visual}px,0,0)`;
  };
  const neutralize = () => {
    for (const c of cards) {
      if (c.neutral || !c.transform) continue;
      gsap.set(c.transform, { rotationY: 0, rotationX: 0, z: 0, scale: 1, force3D: true });
      c.neutral = true;
    }
  };
  const applyLean = () => {
    const l = lean;
    const p = Math.abs(l);
    if (p < 0.001) return neutralize(), void (lean = 0);
    for (const c of cards) {
      if (!c.transform) continue;
      const rel = clamp((c.left - visual + c.width * 0.5 - half) / half, -1, 1);
      const a = Math.abs(rel);
      const depth = Math.min(p * (1 + POSITION_INFLUENCE * a), MAX_DEPTH_INFLUENCE);
      gsap.set(c.transform, {
        rotationY: clamp(l * cfg.maxVelocityRotateY + rel * cfg.maxPositionRotateY * depth, -cfg.clampRotateY, cfg.clampRotateY),
        rotationX: clamp(rel * cfg.maxPositionRotateX * depth, -cfg.maxPositionRotateX, cfg.maxPositionRotateX),
        z: clamp(depth * ((1 - a) * cfg.maxCenterZ - a * cfg.maxEdgeRecessZ) + l * cfg.maxLeanZ, -cfg.clampZ, cfg.clampZ),
        scale: 1 + depth * cfg.maxScaleDelta,
        force3D: true,
      });
      c.neutral = false;
    }
  };
  const frame = () => {
    if (!isDesktop()) return;
    visual = lerp(visual, pos, cfg.visualLerp);
    if (Math.abs(visual - applied) > 0.01) {
      applyTrack();
      applied = visual;
    }
    const target = clamp(frameDelta, -cfg.referenceVelocity * 2, cfg.referenceVelocity * 2);
    velocity =
      Math.abs(target) < VELOCITY_IDLE
        ? lerp(velocity, 0, cfg.velocitySettle)
        : lerp(velocity, target, cfg.velocityFollow);
    velocity = clamp(velocity, -cfg.referenceVelocity * 2, cfg.referenceVelocity * 2);
    if (Math.abs(velocity) < 0.002) velocity = 0;
    frameDelta = 0;
    lean = leanOf(velocity, cfg.referenceVelocity);
    applyLean();
  };
  const addDelta = (delta) => {
    const next = clamp(pos + delta, 0, max);
    frameDelta += next - pos;
    pos = next;
  };
  const onWheel = (e) => {
    if (!isDesktop()) return;
    if (section.querySelector("[data-work-detail-panel][aria-hidden='false']")) return;
    if (e.target instanceof Element && e.target.closest("[data-work-detail-panel]")) return;
    const d = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    if (d === 0) return;
    e.preventDefault();
    addDelta(d * 1.05);
  };
  const onResize = () => {
    measure();
    neutralize();
    applied = -9999;
    if (!isDesktop()) {
      track.style.removeProperty("transform");
    }
  };

  measure();
  applyTrack();
  gsap.ticker.add(frame);
  window.addEventListener("wheel", onWheel, { passive: false });
  window.addEventListener("resize", onResize, { passive: true });
  // пересчёт после загрузки картинок
  window.addEventListener("load", measure, { once: true });

  return () => {
    gsap.ticker.remove(frame);
    window.removeEventListener("wheel", onWheel);
    window.removeEventListener("resize", onResize);
    track.style.removeProperty("transform");
    for (const c of cards) c.transform && gsap.set(c.transform, { clearProps: "transform" });
  };
}

/** Панели деталей: открытие с клон-флайтом обложки, закрытие, переключение. */
function initWorkPanels(section) {
  const stage = section.querySelector("[data-works-stage]");
  const panels = [...document.querySelectorAll("[data-work-detail-panel]")];
  if (!stage || panels.length === 0) return () => {};
  const OPEN_CLASS = "is-work-detail-open";
  const byId = new Map();

  let active = null; // { card, panel, sourceImage, sourceWrapper, heroRect }
  let busy = false;
  let tl = null;
  let clone = null;
  let galleryApi = null; // опыт WebGL-галереи активной панели (в оригинале — один на страницу)
  const splits = [];

  const destroyGallery = () => {
    galleryApi?.();
    galleryApi = null;
  };

  const setPanelState = (panel, open) => {
    panel.inert = !open;
    panel.setAttribute("aria-hidden", open ? "false" : "true");
  };
  const dispatchScroll = () => requestAnimationFrame(() => window.dispatchEvent(new Event("scroll")));

  function hidePanel(panel) {
    setPanelState(panel, false);
    dispatchScroll();
    gsap.set(panel, { autoAlpha: 0, pointerEvents: "none", clearProps: "transform" });
  }
  function preparePanel(panel) {
    setPanelState(panel, true);
    dispatchScroll();
    panel.scrollTop = 0;
    gsap.set(panel, { autoAlpha: 0, pointerEvents: "auto" });
  }

  for (const p of panels) {
    const id = p.dataset.workDetailId;
    if (id) byId.set(id, p);
    hidePanel(p);
  }

  const bits = (panel) => ({
    back: panel.querySelector("[data-work-detail-close]"),
    lines: [...panel.querySelectorAll("[data-work-detail-line]")],
    hero: panel.querySelector("[data-work-detail-hero-image]"),
    heroFigure: panel.querySelector("[data-work-detail-hero-image]")?.closest("[data-gallery-item]") ?? null,
    secondary: [...panel.querySelectorAll("[data-gallery-item]")].filter(
      (f) => !f.querySelector("[data-work-detail-hero-image]"),
    ),
    revealItems: [...panel.querySelectorAll("[data-work-detail-reveal]")],
  });

  const killClone = () => {
    tl?.kill();
    tl = null;
    clone?.remove();
    clone = null;
  };
  const revertSplits = () => {
    for (const s of splits.splice(0)) s.revert();
  };

  const makeClone = (img, rect) => {
    const el = document.createElement("img");
    el.src = img.currentSrc || img.src;
    el.alt = "";
    el.decoding = "async";
    Object.assign(el.style, {
      position: "fixed",
      left: `${rect.left}px`,
      top: `${rect.top}px`,
      width: `${rect.width}px`,
      height: `${rect.height}px`,
      objectFit: "cover",
      pointerEvents: "none",
      zIndex: "60",
    });
    document.body.appendChild(el);
    return el;
  };
  const rectOf = (el) => {
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, width: r.width, height: r.height };
  };

  // последовательный каскад reveal-элементов панели (шаг 0.08 между стартами)
  const revealPanelItems = (tl2, items, at) => {
    items.forEach((item, i) => {
      tl2.add(
        revealLines([item], { duration: 0.86, staggerEach: 0.045, revertOnComplete: false, splitCollector: splits }),
        i === 0 ? at : "<+=0.08",
      );
    });
  };
  // обратный каскад при закрытии/переключении (шаг 0.025, с конца)
  const hidePanelItems = (tl2, items, at) => {
    [...items].reverse().forEach((item, i) => {
      tl2.add(hideLines([item], { duration: 0.42, ease: "power2.in", splitCollector: splits }), i === 0 ? at : "<+=0.025");
    });
  };

  function openWork(card) {
    if (busy || active) return;
    const id = card.dataset.worksProjectId;
    const panel = id ? byId.get(id) : null;
    const sourceWrapper = card.querySelector("[data-works-card-image]");
    const sourceImage = sourceWrapper?.querySelector("img");
    if (!panel || !sourceWrapper || !sourceImage) return;
    const b = bits(panel);
    if (!b.hero) return;

    const canvas = panel.querySelector("[data-gallery-webgl-canvas]");
    const canvasActive = isDesktopGallery(canvas);
    const cardRect = rectOf(sourceImage);
    const heroRect = rectOf(b.hero);
    busy = true;
    active = { card, panel, sourceImage, sourceWrapper, heroRect };
    section.classList.add(OPEN_CLASS);
    killClone();
    revertSplits();
    preparePanel(panel);
    gsap.set(b.revealItems, { opacity: 0, clearProps: "transform" });
    gsap.set(b.lines, { scaleX: 0, transformOrigin: "0% 50%" });
    if (b.back) gsap.set(b.back, { opacity: 0 });
    if (canvasActive) gsap.set(canvas, { autoAlpha: 0 });
    gsap.set(b.hero, { opacity: 0 });
    gsap.set(b.secondary, { opacity: 0 });

    if (prefersReducedMotion()) {
      gsap.set(panel, { autoAlpha: 1 });
      gsap.set(stage, { autoAlpha: 0 });
      gsap.set([b.hero, b.revealItems, b.secondary], { opacity: 1 });
      gsap.set(b.lines, { scaleX: 1 });
      if (b.back) gsap.set(b.back, { opacity: 1 });
      if (canvasActive) gsap.set(canvas, { autoAlpha: 1 });
      busy = false;
      return;
    }

    // клон обложки летит на место hero-картинки
    clone = makeClone(sourceImage, cardRect);
    gsap.set(sourceWrapper, { opacity: 0 });
    // опыт галереи (луп + WebGL) стартует с открытием: прячет DOM-картинки (q)
    destroyGallery();
    galleryApi = initGalleryExperience(panel, { reduced: false });
    tl = gsap.timeline({
      defaults: { overwrite: "auto" },
      onComplete: () => {
        clone?.remove();
        clone = null;
        gsap.set(b.hero, { opacity: canvasActive ? 0 : 1 });
        if (canvasActive) gsap.set(canvas, { autoAlpha: 1 });
        busy = false;
      },
    });
    tl.to(stage, { autoAlpha: 0, duration: 0.55, ease: "power2.out" }, 0).to(
      panel,
      { autoAlpha: 1, duration: 0.55, ease: "power2.out" },
      0,
    );
    tl.to(clone, { left: heroRect.left, top: heroRect.top, width: heroRect.width, height: heroRect.height, duration: 1.15, ease: "expo.inOut" }, 0.08);
    revealPanelItems(tl, b.revealItems, 0.62);
    if (b.back)
      tl.add(revealLines([b.back], { duration: 0.9, revertOnComplete: false, splitCollector: splits }), 0.72);
    tl.to(b.lines, { scaleX: 1, duration: 0.9, ease: "power3.out", stagger: 0.045 }, 0.78);
    if (canvasActive) {
      // канвас берёт показ галереи на себя: DOM-картинки остаются скрытыми
      tl.to(canvas, { autoAlpha: 1, duration: 0.22, ease: "power2.out" }, 1.18);
      tl.set(b.hero, { opacity: 0 }, 1.42);
    } else {
      tl.set(b.hero, { opacity: 1 }, 1.18);
    }
    tl.to(b.secondary, { opacity: 1, duration: 0.5, ease: "power2.out", stagger: 0.045 }, 1.24);
    tl.to(clone, { opacity: 0, duration: 0.18, ease: "power2.out" }, 1.2);
  }

  function closeWork() {
    if (!active || busy) return;
    const { panel, sourceImage, sourceWrapper, heroRect } = active;
    const b = bits(panel);
    const canvas = panel.querySelector("[data-gallery-webgl-canvas]");
    const canvasActive = isDesktopGallery(canvas);

    const finish = () => {
      killClone();
      revertSplits();
      destroyGallery();
      hidePanel(panel);
      gsap.set(stage, { autoAlpha: 1 });
      gsap.set(sourceWrapper, { opacity: 1 });
      gsap.set(b.hero, { opacity: 1, clearProps: "opacity" });
      if (b.back) gsap.set(b.back, { opacity: 1 });
      if (canvas) gsap.set(canvas, { autoAlpha: 0 });
      gsap.set(b.secondary, { opacity: 1, clearProps: "opacity" });
      gsap.set(b.lines, { scaleX: 1, clearProps: "transform" });
      active = null;
      section.classList.remove(OPEN_CLASS);
      busy = false;
    };

    if (prefersReducedMotion() || !b.hero) return finish();

    busy = true;
    killClone();
    // картинка для обратного полёта — логика чанка: hero, если виден (или галерея
    // не прокручена); иначе лучший по перекрытию пункт; при прокрученной галерее
    // без видимых пунктов — клона нет вовсе
    const galleryWrapper = panel.querySelector("[data-work-detail-gallery]");
    const scrolled = Math.abs(readContentTranslateY(panel.querySelector("[data-lenis-gallery-content]"))) > 2;
    const heroFigureRect = b.heroFigure?.getBoundingClientRect() ?? null;
    const wrapRect = galleryWrapper?.getBoundingClientRect() ?? null;
    const overlap = (a, c) =>
      a && c ? Math.max(0, Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top)) / Math.max(a.height, 1) : 0;
    const srcOf = (img) => img.currentSrc || img.src;
    let fly = null;
    if (heroFigureRect && (!scrolled || overlap(heroFigureRect, wrapRect) >= 0.35)) {
      fly = { image: b.hero, rect: heroFigureRect, isHero: true };
    } else {
      let best = null;
      for (const fig of b.secondary) {
        const img = fig.querySelector("img");
        if (!img) continue;
        const rect = fig.getBoundingClientRect();
        const ratio = overlap(rect, wrapRect);
        if (ratio <= 0) continue;
        if (!best || ratio > best.ratio) best = { img, rect, ratio };
      }
      if (best && best.ratio >= 0.5)
        fly = { image: best.img, rect: best.rect, isHero: srcOf(best.img) === srcOf(b.hero) };
    }
    if (!fly && !scrolled) fly = { image: b.hero, rect: heroRect, isHero: false };

    const cardRect = rectOf(sourceImage);
    const n = b.revealItems.length;
    const F = Math.max(n > 0 ? 0.42 + Math.max(0, n - 1) * 0.025 : 0, b.back ? 0.58 : 0) + 0.12;
    if (fly) {
      clone = makeClone(fly.image, fly.rect);
      gsap.set(b.hero, { opacity: 0 });
    }
    gsap.set(sourceWrapper, { opacity: 0 });

    tl = gsap.timeline({ defaults: { overwrite: "auto" }, onComplete: finish });
    tl.to(b.secondary, { opacity: 0, duration: 0.3, ease: "power2.in", stagger: { each: 0.025, from: "end" } }, 0);
    tl.to(b.lines, { scaleX: 0, duration: 0.32, ease: "power2.in", stagger: { each: 0.035, from: "end" } }, 0);
    hidePanelItems(tl, b.revealItems, 0);
    if (b.back) {
      const backLine = b.back.querySelector("[data-line]");
      tl.set(backLine, { willChange: "transform", force3D: true }, 0);
      tl.to(backLine, { yPercent: 102, duration: 0.58, ease: "power3.inOut", force3D: true }, 0);
      tl.set(b.back, { opacity: 0 }, 0.58);
    }
    if (canvasActive) tl.to(canvas, { autoAlpha: 0, duration: 0.28, ease: "power2.in" }, 0);
    tl.to(stage, { autoAlpha: 1, duration: 0.45, ease: "power2.out" }, F);
    if (fly) {
      tl.to(clone, { left: cardRect.left, top: cardRect.top, width: cardRect.width, height: cardRect.height, duration: 1, ease: "expo.inOut" }, F);
      if (!fly.isHero) tl.to(clone, { opacity: 0, duration: 0.22, ease: "power2.out" }, F + 0.86);
      tl.to(sourceWrapper, { opacity: 1, duration: fly.isHero ? 0.12 : 0.24, ease: "power2.out" }, fly.isHero ? F + 0.96 : F + 0.84);
    } else {
      tl.to(sourceWrapper, { opacity: 1, duration: 0.45, ease: "power2.out" }, F);
    }
    tl.to(panel, { autoAlpha: 0, duration: 0.45, ease: "power2.out" }, F + 0.55);
  }

  function switchWork(id) {
    if (busy || !active) return;
    const panel = byId.get(id);
    const card = [...section.querySelectorAll("[data-works-card]")].find((c) => c.dataset.worksProjectId === id);
    const sourceWrapper = card?.querySelector("[data-works-card-image]");
    const sourceImage = sourceWrapper?.querySelector("img");
    if (!panel || !card || !sourceWrapper || !sourceImage || panel === active.panel) return;
    const prev = active;
    const b = bits(panel);
    if (!b.hero) return;
    const canvas = panel.querySelector("[data-gallery-webgl-canvas]");
    const canvasActive = isDesktopGallery(canvas);
    const prevBits = bits(prev.panel);
    busy = true;
    killClone();
    destroyGallery();
    const prevSplits = splits.splice(0);

    gsap.set(prev.sourceWrapper, { clearProps: "opacity" });
    gsap.set(sourceWrapper, { opacity: 0 });
    preparePanel(panel);
    gsap.set(b.revealItems, { opacity: 0, clearProps: "transform" });
    gsap.set(b.lines, { scaleX: 0, transformOrigin: "0% 50%" });
    if (b.back) gsap.set(b.back, { opacity: 0 });
    if (canvasActive) gsap.set(canvas, { autoAlpha: 0 });
    gsap.set(b.hero, { opacity: canvasActive ? 0 : 1 });
    gsap.set(b.secondary, { opacity: 0 });
    active = { card, panel, sourceImage, sourceWrapper, heroRect: rectOf(b.hero) };

    if (prefersReducedMotion()) {
      hidePanel(prev.panel);
      for (const s of prevSplits) s.revert();
      gsap.set(panel, { autoAlpha: 1, pointerEvents: "auto" });
      gsap.set([b.hero, b.revealItems, b.secondary], { opacity: 1 });
      gsap.set(b.lines, { scaleX: 1 });
      if (b.back) gsap.set(b.back, { opacity: 1 });
      if (canvasActive) gsap.set(canvas, { autoAlpha: 1 });
      busy = false;
      return;
    }

    // опыт галереи пересоздаётся под новую панель
    galleryApi = initGalleryExperience(panel, { reduced: false });
    tl = gsap.timeline({
      defaults: { overwrite: "auto" },
      onComplete: () => {
        hidePanel(prev.panel);
        for (const s of prevSplits) s.revert();
        gsap.set(b.hero, { opacity: canvasActive ? 0 : 1 });
        if (canvasActive) gsap.set(canvas, { autoAlpha: 1 });
        busy = false;
      },
    });
    tl.to(prev.panel, { autoAlpha: 0, duration: 0.42, ease: "power2.inOut" }, 0);
    tl.to(panel, { autoAlpha: 1, duration: 0.5, ease: "power2.out" }, 0.18);
    tl.to(b.secondary, { opacity: 1, duration: 0.45, ease: "power2.out", stagger: 0.04 }, 0.48);
    tl.to(b.lines, { scaleX: 1, duration: 0.82, ease: "power3.out", stagger: 0.04 }, 0.36);
    revealPanelItems(tl, b.revealItems, 0.24);
    if (b.back) tl.add(revealLines([b.back], { duration: 0.9, revertOnComplete: false, splitCollector: splits }), 0.3);
    if (canvasActive) tl.to(canvas, { autoAlpha: 1, duration: 0.24, ease: "power2.out" }, 0.44);
  }

  const onClick = (e) => {
    const target = e.target instanceof Element ? e.target : null;
    if (!target) return;
    const nextLink = target.closest("[data-work-detail-next-link]");
    if (nextLink) {
      e.preventDefault();
      switchWork((nextLink.getAttribute("href") ?? "").replace(/^#work-/, ""));
      return;
    }
    if (target.closest("[data-work-detail-close]")) {
      e.preventDefault();
      closeWork();
      return;
    }
    const cardLink = target.closest("[data-works-card-link]");
    if (!cardLink || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const card = cardLink.closest("[data-works-card]");
    if (card) {
      e.preventDefault();
      openWork(card);
    }
  };
  const onKey = (e) => {
    if (e.key === "Escape") closeWork();
  };

  document.addEventListener("click", onClick);
  window.addEventListener("keydown", onKey);
  return () => {
    document.removeEventListener("click", onClick);
    window.removeEventListener("keydown", onKey);
    killClone();
    revertSplits();
    destroyGallery();
    if (active) {
      hidePanel(active.panel);
      gsap.set(active.sourceWrapper, { opacity: 1 });
      active = null;
    }
    section.classList.remove(OPEN_CLASS);
    gsap.set(stage, { autoAlpha: 1, clearProps: "opacity,visibility" });
    for (const p of panels) hidePanel(p);
  };
}

/** Кейс-страница (variant="page"): reveal-таймлайн M() из чанка _slug_.astro. */
export function initWorkDetailPage() {
  const panel = document.querySelector("[data-work-detail-panel][data-work-detail-variant='page']");
  if (!panel) return () => {};
  const bits_ = {
    back: panel.querySelector("[data-work-detail-back]"),
    lines: [...panel.querySelectorAll("[data-work-detail-line]")],
    galleryWrapper: panel.querySelector("[data-lenis-gallery-content]"),
    revealItems: [...panel.querySelectorAll("[data-work-detail-reveal]")],
  };
  const splits = [];
  const reduced = prefersReducedMotion();
  // галерея на кейс-странице живёт постоянно: deferTextureImageHide — DOM-картинки
  // прячутся только после первого кадра канваса (без вспышки)
  const galleryApi = initGalleryExperience(panel, { reduced, deferTextureImageHide: true });

  if (reduced) {
    gsap.set([bits_.galleryWrapper, bits_.revealItems].filter(Boolean), { opacity: 1 });
    gsap.set(bits_.lines, { scaleX: 1 });
    if (bits_.back) gsap.set(bits_.back, { opacity: 1 });
    return () => {
      galleryApi();
    };
  }

  gsap.set(bits_.revealItems, { opacity: 0, clearProps: "transform" });
  gsap.set(bits_.lines, { scaleX: 0, transformOrigin: "0% 50%" });
  if (bits_.back) gsap.set(bits_.back, { opacity: 0 });
  if (bits_.galleryWrapper) gsap.set(bits_.galleryWrapper, { opacity: 0 });

  const tl = gsap.timeline({ defaults: { overwrite: "auto" }, delay: 0.12 });
  if (bits_.galleryWrapper)
    tl.to(bits_.galleryWrapper, { opacity: 1, duration: 0.72, ease: "power2.out" }, 0.04);
  tl.to(bits_.lines, { scaleX: 1, duration: 0.9, ease: "power3.out", stagger: 0.045 }, 0.08);
  bits_.revealItems.forEach((item, i) => {
    tl.add(revealLines([item], { duration: 0.86, staggerEach: 0.045, revertOnComplete: false, splitCollector: splits }), i === 0 ? 0 : "<+=0.08");
  });
  if (bits_.back)
    tl.add(revealLines([bits_.back], { duration: 0.9, revertOnComplete: false, splitCollector: splits }), 0.08);
  requestAnimationFrame(() => window.dispatchEvent(new Event("scroll")));

  return () => {
    tl.kill();
    for (const s of splits) s.revert();
    splits.length = 0;
    galleryApi();
  };
}

export function initWorksPage(section) {
  const cleanups = [];
  const reduced = prefersReducedMotion();
  const stage = section.querySelector("[data-works-stage]");
  const title = section.querySelector("[data-animate='works-title']");
  const count = section.querySelector("[data-animate='works-count']");
  const cards = [...section.querySelectorAll("[data-works-card]")];

  const showAllInstant = () => {
    const heads = [title, count].filter(Boolean);
    gsap.set(heads, { opacity: 1, clearProps: "opacity" });
    for (const card of cards) {
      const shell = card.querySelector("[data-reveal-image-overlay]");
      const img = card.querySelector("[data-reveal-image]");
      if (shell) gsap.set(shell, { opacity: 0, visibility: "hidden", clipPath: "inset(0 100% 0 0)" });
      if (img) gsap.set(img, { opacity: 1, xPercent: 0, clearProps: "clipPath,transform" });
      for (const line of card.querySelectorAll("[data-reveal-line]")) {
        gsap.set(line, { opacity: 1, clearProps: "opacity,transform" });
        gsap.set(line.querySelectorAll("[data-line], .line"), { yPercent: 0, opacity: 1, clearProps: "transform,willChange" });
      }
    }
  };

  if (reduced) {
    showAllInstant();
  } else {
    // тайминги чанка: title 0.45, карточки i * 0.2, count 1.0
    const ms = mobileScale();
    const delayed = [];
    title &&
      delayed.push(
        gsap.delayedCall(0.45, () =>
          revealLines([title], { duration: 0.9, scale: ms, staggerEach: 0.07 }),
        ),
      );
    cards.forEach((card, i) => {
      delayed.push(
        gsap.delayedCall(i * 0.2, () => {
          const overlay = card.querySelector("[data-reveal-image-overlay]");
          const image = card.querySelector("[data-reveal-image]");
          const lines = [...card.querySelectorAll("[data-reveal-line]")];
          const tl = gsap.timeline();
          overlay && image && tl.add(playImageReveal(overlay, image), 0);
          lines.length > 0 &&
            tl.add(revealLines(lines, { parallelBlocks: true, duration: 0.9, staggerEach: 0.2, scale: ms }), 0);
        }),
      );
    });
    count &&
      delayed.push(
        gsap.delayedCall(1.0, () => revealLines([count], { duration: 0.9, scale: ms, staggerEach: 0.07 })),
      );
    cleanups.push(() => {
      for (const d of delayed) d.kill();
    });
  }

  if (!reduced) cleanups.push(initTrackDrive(section));
  cleanups.push(initWorkPanels(section));

  return () => {
    for (const fn of cleanups) fn();
  };
}

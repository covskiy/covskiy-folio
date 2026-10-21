import gsap from "gsap";
import { Observer } from "gsap/Observer";
import { mobileScale, prefersReducedMotion } from "./motion";
import { revealLines } from "./lines";
import { playImageReveal } from "./image-reveal";

gsap.registerPlugin(Observer);

/** Страница works (порт kit/works.js): входной каскад reveal'ов
    (initWorksPage) + виртуальный горизонтальный драйв трека
    (initTrackDrive).

    Каскад — НЕ scroll-reveal'ы: трек ведёт виртуальный драйв (колесо/
    тач), страницы-скролла у секции на десктопе нет, привязать раскрытие
    к ScrollTrigger не к чему, поэтому каскад играется по загрузке и на
    десктопе, и на мобайле. Тайминги чанка works.astro эталона целиком:
    заголовок 0.45, карточки i·0.2, счётчик 1.0, длительность 0.9
    (на мобайле ×0.86 — mobileScale).

    Драйв — порт initTrackDrive: колесо → addDelta ×1.05, визуальная
    позиция едет lerp'ом, скорость кормит 3D-наклон карточек. Параметры
    DRIVE (Se/Ce чанка) целиком, lean-формула — по одному не менять.
    Отличия от эталона (осознанные, у нас под секцией живёт футер):
    1) колесо потребляется только над секцией драйва и только когда трек
       может ехать в сторону жеста (edge-passthrough — иначе до футера
       не доехать); 2) слушатель в capture-фазе с stopPropagation —
       иначе Lenis (bubble на window) успевает прокрутить страницу
       параллельно с треком; 3) тач-драг (у эталона дыра: тач-планшет
       видит трек, но не может его двигать) — Observer, свайп ведёт трек
       1:1 без инерции, паттерн horizontal-story.

    Хуки: [data-works-viewport] / [data-works-track], карточки
    [data-works-card] со слоем [data-works-card-transform] (3D-наклон),
    [data-works-title], [data-works-count], строки [data-reveal-line] и
    пара image-reveal (shell/overlay/image).

    reduced-motion: всё мгновенно, драйв не стартует. Каждый
    инициализатор возвращает teardown для pagehide-протокола. */

// ── Драйв трека: десктоп/мобайл наборы (из чанка works.astro: Se / Ce) ──
const DRIVE = {
  desktop: {
    visualLerp: 0.14,
    velocityFollow: 0.18,
    velocitySettle: 0.1,
    referenceVelocity: 13,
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
} as const;

const VELOCITY_IDLE = 0.35;
const POSITION_INFLUENCE = 0.08;
const MAX_DEPTH_INFLUENCE = 0.52;

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));
// наклон от скорости: sign * 0.5 * (1 - exp(-|v/ref| * 0.95))
const leanOf = (v: number, ref: number): number => {
  if (ref <= 0) return 0;
  const n = v / ref;
  return (Math.sign(n) || 0) * 0.5 * (1 - Math.exp(-Math.abs(n) * 0.95));
};

/** Виртуальный горизонтальный драйв трека + 3D-наклон карточек.
    В оригинале — Lenis virtualScroll; у нас колесо/тач → addDelta.
    perspective 1000 из набора DRIVE дублируется в works.css (секция и
    вьюпорт) — CSS владеет сценой, модуль только трансформами. */
function initTrackDrive(section: HTMLElement): () => void {
  const viewport = section.querySelector<HTMLElement>("[data-works-viewport]");
  const track = section.querySelector<HTMLElement>("[data-works-track]");
  if (!viewport || !track) return () => {};

  const cards = [...section.querySelectorAll<HTMLElement>("[data-works-card]")].map((root) => ({
    root,
    transform: root.querySelector<HTMLElement>("[data-works-card-transform]"),
    left: 0,
    width: 0,
    neutral: true,
  }));

  let cfg: (typeof DRIVE)["desktop" | "mobile"] = DRIVE.desktop;
  let max = 0;
  let pos = 0; // целевая позиция
  let visual = 0; // визуальная (lerp)
  let frameDelta = 0;
  let velocity = 0;
  let half = 1;
  let applied = -9999;
  let lean = 0;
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
    if (p < 0.001) {
      neutralize();
      lean = 0;
      return;
    }
    for (const c of cards) {
      if (!c.transform) continue;
      const rel = clamp((c.left - visual + c.width * 0.5 - half) / half, -1, 1);
      const a = Math.abs(rel);
      const depth = Math.min(p * (1 + POSITION_INFLUENCE * a), MAX_DEPTH_INFLUENCE);
      gsap.set(c.transform, {
        rotationY: clamp(
          l * cfg.maxVelocityRotateY + rel * cfg.maxPositionRotateY * depth,
          -cfg.clampRotateY,
          cfg.clampRotateY,
        ),
        rotationX: clamp(
          rel * cfg.maxPositionRotateX * depth,
          -cfg.maxPositionRotateX,
          cfg.maxPositionRotateX,
        ),
        z: clamp(
          depth * ((1 - a) * cfg.maxCenterZ - a * cfg.maxEdgeRecessZ) + l * cfg.maxLeanZ,
          -cfg.clampZ,
          cfg.clampZ,
        ),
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
  const addDelta = (delta: number) => {
    const next = clamp(pos + delta, 0, max);
    frameDelta += next - pos;
    pos = next;
  };

  const onWheel = (e: WheelEvent) => {
    if (!isDesktop()) return;
    // потребляем колесо только над секцией драйва: футер ниже секции —
    // обычный поток, страница должна скроллиться
    if (!(e.target instanceof Element) || !section.contains(e.target)) return;
    const d = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    if (d === 0) return;
    // край трека в направлении жеста (или ехать некуда) — событие уходит
    // странице (edge-passthrough: до футера иначе не доехать)
    if (max <= 0 || (pos <= 0 && d < 0) || (pos >= max && d > 0)) return;
    e.preventDefault();
    // capture + stopPropagation: Lenis слушает wheel в bubble на window —
    // не дать ему прокрутить страницу параллельно с треком
    e.stopPropagation();
    addDelta(d * 1.05);
  };
  // capture-фаза: наш обработчик срабатывает до bubble-слушателей window
  window.addEventListener("wheel", onWheel, { capture: true, passive: false });

  // тач-свайп ведёт трек 1:1 без инерции (решение 2026-10-05, как в
  // horizontal-story); вертикальный свайп не трогаем — браузер скроллит
  const observer = Observer.create({
    target: section,
    type: "touch",
    dragMinimum: 8,
    onMove: (self) => {
      if (!isDesktop()) return;
      if (Math.abs(self.deltaX) > Math.abs(self.deltaY)) addDelta(-self.deltaX);
    },
  });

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
  window.addEventListener("resize", onResize, { passive: true });
  // пересчёт после загрузки «картинок» (плейсхолдеры — svg, но шрифты
  // тоже меняют ширину трека)
  window.addEventListener("load", measure, { once: true });

  return () => {
    gsap.ticker.remove(frame);
    window.removeEventListener("wheel", onWheel, { capture: true });
    window.removeEventListener("resize", onResize);
    window.removeEventListener("load", measure);
    observer.kill();
    track.style.removeProperty("transform");
    for (const c of cards) {
      if (c.transform) gsap.set(c.transform, { clearProps: "transform" });
    }
  };
}

/** Каскад reveal'ов + драйв (см. шапку модуля). */
export function initWorksPage(section: HTMLElement): () => void {
  const cleanups: Array<() => void> = [];
  const title = section.querySelector<HTMLElement>("[data-works-title]");
  const count = section.querySelector<HTMLElement>("[data-works-count]");
  const cards = [...section.querySelectorAll<HTMLElement>("[data-works-card]")];

  // мгновенный показ: финальные состояния на всё, включая
  // data-line-ready — CSS-стартовое скрытие перестаёт матчиться
  const showAllInstant = () => {
    for (const head of [title, count]) {
      if (!head) continue;
      head.setAttribute("data-line-ready", "");
      gsap.set(head, { opacity: 1, clearProps: "opacity" });
    }
    for (const card of cards) {
      const overlay = card.querySelector<HTMLElement>("[data-reveal-image-overlay]");
      const image = card.querySelector<HTMLElement>("[data-reveal-image]");
      if (overlay) {
        gsap.set(overlay, { opacity: 0, visibility: "hidden", clipPath: "inset(0 100% 0 0)" });
      }
      if (image) gsap.set(image, { opacity: 1, xPercent: 0, clearProps: "clipPath,transform" });
      for (const line of card.querySelectorAll<HTMLElement>("[data-reveal-line]")) {
        line.setAttribute("data-line-ready", "");
        gsap.set(line, { opacity: 1, clearProps: "opacity,transform" });
        gsap.set(line.querySelectorAll("[data-line], .split-line"), {
          yPercent: 0,
          opacity: 1,
          clearProps: "transform,willChange",
        });
      }
    }
  };

  if (prefersReducedMotion()) {
    showAllInstant();
    return () => {};
  }

  const ms = mobileScale();
  const delayed: gsap.core.Tween[] = [];

  // тайминги чанка: title 0.45, карточки i * 0.2, count 1.0 —
  // параметры связаны, по одному не менять
  if (title) {
    delayed.push(
      gsap.delayedCall(0.45, () =>
        revealLines([title], { duration: 0.9, scale: ms, staggerEach: 0.07 }),
      ),
    );
  }

  cards.forEach((card, i) => {
    delayed.push(
      gsap.delayedCall(i * 0.2, () => {
        const overlay = card.querySelector<HTMLElement>("[data-reveal-image-overlay]");
        const image = card.querySelector<HTMLElement>("[data-reveal-image]");
        const lines = [...card.querySelectorAll<HTMLElement>("[data-reveal-line]")];
        const tl = gsap.timeline();
        if (overlay && image) tl.add(playImageReveal(overlay, image), 0);
        if (lines.length > 0) {
          tl.add(
            revealLines(lines, {
              parallelBlocks: true,
              duration: 0.9,
              staggerEach: 0.2,
              scale: ms,
            }),
            0,
          );
        }
      }),
    );
  });

  if (count) {
    delayed.push(
      gsap.delayedCall(1, () =>
        revealLines([count], { duration: 0.9, scale: ms, staggerEach: 0.07 }),
      ),
    );
  }

  cleanups.push(() => {
    for (const d of delayed) d.kill();
  });

  cleanups.push(initTrackDrive(section));

  return () => {
    for (const fn of cleanups) fn();
  };
}

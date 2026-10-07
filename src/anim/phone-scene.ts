import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { prefersReducedMotion } from "./motion";

gsap.registerPlugin(ScrollTrigger);

/** CSS 3D-сцена телефона слайда PWA (глава 03 home). Порт сценария демо
    reference/phone3d на GSAP без three.js: всплытие ребром снизу с лёгким
    масштабом → пауза ~0.5с → разворот экраном с «перелётом» (back.out),
    затем покачивание в покое и наклон за курсором.

    Слои трансформаций разведены по элементам (см. разметку сцены):
    [data-phone-rig] — tilt (rotationX/Y), [data-phone-float] — idle-
    покачивание (yPercent), [data-phone] — интро (yPercent/scale/rotationY).
    CSS-дефолт — финальный кадр: стартовые состояния выставляет таймлайн
    (fromTo с immediateRender), no-JS и reduced-motion видят собранный
    телефон.

    Десктоп (≥768): старт по containerAnimation истории («left 75%» —
    тексты слайда успевают раскрыться раньше, на «left 80%»); onLeaveBack
    отматывает интро — при возврате оно проигрывается заново. Мобайл:
    вертикальный триггер «top 75%», без tilt. reduced-motion: модуль не
    инициализируется вовсе. */

const APPEAR_DUR = 0.95; // всплытие снизу, сек (демо)
const SPIN_DELAY = 0.5; // пауза перед разворотом, сек (демо)
const SPIN_DUR = 1.3; // разворот экраном, сек (демо)
const SPIN_EASE = "back.out(1.2)"; // «перелёт» демо (easeOutBack c=1.2)
const TILT_X = 7; // лимит наклона по вертикали, ° (демо)
const TILT_Y = 9; // лимит наклона по горизонтали, ° (демо)
const TILT_DUR = 0.45; // ≈ экспоненциальное сглаживание демо (k=6.5/с)
const BOB_SPEED = 1.35; // цикл покачивания, рад/с (демо)
const BOB_AMP = 1.7; // амплитуда покачивания, % высоты телефона (демо)
const INTRO_RISE = -30; // стартовая высота интро, % высоты (демо: −0.62/2.1)
const INTRO_SCALE = 0.88; // стартовый масштаб (демо)
const SHADOW_SCALE = 1.31; // тень крупнее, пока телефон низко (демо)
const SHADOW_OPACITY = 0.75; // и бледнее; финал — 0.62 в CSS
const NUDGE_X = 6; // подвив текста навстречу интро, ед. макета

export type PhoneSceneOptions = {
  /** таймлайн горизонтальной истории; геттер — как в reveals.ts */
  containerAnimation?: (() => gsap.core.Animation | null) | gsap.core.Animation | null;
};

export function initPhoneScene(scope: HTMLElement, opts: PhoneSceneOptions = {}): () => void {
  const scene = scope.querySelector<HTMLElement>("[data-phone-scene]");
  if (!scene || prefersReducedMotion()) return () => {};

  const rig = scene.querySelector<HTMLElement>("[data-phone-rig]");
  const float = scene.querySelector<HTMLElement>("[data-phone-float]");
  const phone = scene.querySelector<HTMLElement>("[data-phone]");
  const shadow = scene.querySelector<HTMLElement>("[data-phone-shadow]");
  const text = scope.querySelector<HTMLElement>(".services-head-bottom");
  const clock = scene.querySelector<HTMLElement>("[data-phone-clock]");

  // Живые часы статус-бара экрана: обновление раз в полминуты.
  const tickClock = () => {
    if (clock)
      clock.textContent = new Date().toLocaleTimeString("ru-RU", {
        hour: "2-digit",
        minute: "2-digit",
      });
  };
  tickClock();
  const clockTimer = window.setInterval(tickClock, 30_000);

  // Интро собирается на брейкпоинт и остаётся запаузенным: триггер даёт
  // play(), уход назад отматывает progress(0). fromTo-твины на позиции 0
  // с immediateRender ставят стартовые состояния сразу при сборке.
  const buildIntro = (withNudge: boolean) => {
    const tl = gsap.timeline({ paused: true, defaults: { ease: "power2.out" } });
    tl.fromTo(
      phone,
      { yPercent: INTRO_RISE, scale: INTRO_SCALE, rotationY: -90 },
      { yPercent: 0, scale: 1, duration: APPEAR_DUR },
      0,
    );
    tl.to(phone, { rotationY: 0, duration: SPIN_DUR, ease: SPIN_EASE }, SPIN_DELAY);
    if (shadow)
      tl.fromTo(
        shadow,
        { scale: SHADOW_SCALE, opacity: SHADOW_OPACITY },
        { scale: 1, opacity: 0.62, duration: APPEAR_DUR },
        0,
      );
    if (withNudge && text)
      tl.fromTo(text, { x: NUDGE_X * (window.innerWidth / 144) }, { x: 0, duration: 1.1 }, 0);
    return tl;
  };

  // Покачивание: полупериод sine.inOut с yoyo — синусоида без rAF-цикла.
  const buildBob = () =>
    gsap.fromTo(
      float,
      { yPercent: -BOB_AMP },
      {
        yPercent: BOB_AMP,
        duration: Math.PI / BOB_SPEED,
        ease: "sine.inOut",
        repeat: -1,
        yoyo: true,
        paused: true,
      },
    );

  const mm = gsap.matchMedia();

  mm.add("(min-width: 768px)", () => {
    if (!rig || !float || !phone) return;
    const rawCA = opts.containerAnimation;
    const ca = typeof rawCA === "function" ? rawCA() : rawCA;

    const intro = buildIntro(true);
    const bob = buildBob();

    const st = ScrollTrigger.create({
      trigger: scene,
      containerAnimation: ca ?? undefined,
      start: "left 75%",
      onEnter: () => intro.play(),
      onLeaveBack: () => intro.pause(0),
      onToggle: (self) => bob.paused(!self.isActive),
    });

    // Скролл уже за линией старта (восстановление позиции, jump): интро
    // не догонит — сразу финальный кадр.
    if (st.progress > 0) intro.progress(1);

    // Tilt за курсором — только при настоящем ховере, тач не дёргает сцену.
    const listeners: Array<() => void> = [];
    if (window.matchMedia("(hover: hover)").matches) {
      const tiltX = gsap.quickTo(rig, "rotationX", { duration: TILT_DUR, ease: "power3.out" });
      const tiltY = gsap.quickTo(rig, "rotationY", { duration: TILT_DUR, ease: "power3.out" });
      const onMove = (e: PointerEvent) => {
        const rect = scene.getBoundingClientRect();
        // смещение курсора от центра → диапазон −1..1, нормировка к
        // единичному кругу: наклон строго пропорционален длине вектора
        let nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        let ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
        const len = Math.hypot(nx, ny);
        if (len > 1) {
          nx /= len;
          ny /= len;
        }
        tiltY(nx * TILT_Y);
        tiltX(-ny * TILT_X);
      };
      const onLeave = () => {
        tiltX(0);
        tiltY(0);
      };
      scene.addEventListener("pointermove", onMove);
      scene.addEventListener("pointerleave", onLeave);
      listeners.push(() => {
        scene.removeEventListener("pointermove", onMove);
        scene.removeEventListener("pointerleave", onLeave);
      });
    }

    return () => {
      st.kill();
      intro.kill();
      bob.kill();
      for (const fn of listeners) fn();
    };
  });

  mm.add("(max-width: 767px)", () => {
    if (!float || !phone) return;
    const intro = buildIntro(false);
    const bob = buildBob();
    const st = ScrollTrigger.create({
      trigger: scene,
      start: "top 75%",
      onEnter: () => intro.play(),
      onLeaveBack: () => intro.pause(0),
      onToggle: (self) => bob.paused(!self.isActive),
    });
    if (st.progress > 0) intro.progress(1);
    return () => {
      st.kill();
      intro.kill();
      bob.kill();
    };
  });

  return () => {
    mm.revert();
    window.clearInterval(clockTimer);
  };
}

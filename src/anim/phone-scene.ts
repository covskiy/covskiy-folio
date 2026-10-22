import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { prefersReducedMotion } from "./motion";

gsap.registerPlugin(ScrollTrigger);

/** CSS 3D-сцена телефона слайда PWA (глава 03 home). Порт сценария демо
    reference/phone3d на GSAP без three.js: всплытие ребром снизу с лёгким
    масштабом → пауза ~0.5с → разворот экраном с «перелётом» (back.out),
    затем покачивание в покое и наклон за курсором.

    Слои трансформаций разведены по элементам (см. разметку сцены):
    [data-phone-stage] — fade интро (autoAlpha), [data-phone-rig] — tilt
    (rotationX/Y), [data-phone-float] — idle-покачивание (yPercent),
    [data-phone] — интро (yPercent/scale/rotationY). Fade живёт на stage,
    а не на phone: opacity < 1 на элементе с preserve-3d принудительно
    даёт transform-style: flat (grouping property), грани схлопываются в
    плоскость телефона, и при rotationY −90° эта плоскость лежит ребром —
    фаза всплытия становится невидимой. Stage сам по себе flat (на нём
    perspective, а не preserve-3d), 3D-цепочка rig → float → phone при
    фейде не разрывается. CSS-дефолт — финальный кадр: стартовые
    состояния выставляет таймлайн (fromTo с immediateRender), no-JS и
    reduced-motion видят собранный телефон.

    Точка старта одна: интро и покачивание просыпаются вместе на линии
    входа («left 75%» / «top 75%») — волна стартует с нулевой точки
    (y = 0, ход вверх), поэтому телефон не дёргается, а до старта в DOM
    нет инлайнового трансформа (immediateRender: false). Сброс — по
    отдельной линии полного ухода из вьюпорта («left 100%»—«right 0%»,
    вертикально «top bottom»—«bottom top»): там волна засыпает в той же
    нулевой позе. Сбрасывается интро только при уходе назад: на линии
    входа сцена ещё четверть видна, а при въезде сцены с той стороны
    onEnter не стреляет — поэтому уход вперёд интро не сбрасывает, при
    возврате телефон въезжает собранным и заново играет только вход
    вперёд (вместе с волной). Мобайл: та же схема вертикально, без tilt.
    reduced-motion: модуль не инициализируется вовсе. */

const APPEAR_DUR = 0.95; // всплытие снизу, сек (демо)
const SPIN_DELAY = 0.5; // пауза перед разворотом, сек (демо)
const SPIN_DUR = 1.3; // разворот экраном, сек (демо)
const SPIN_EASE = "back.out(1.2)"; // «перелёт» демо (easeOutBack c=1.2)
const TILT_X = 8; // лимит наклона по вертикали, ° (демо было 7)
const TILT_Y = 12; // лимит наклона по горизонтали, ° (демо было 9)
const TILT_DUR = 0.45; // ≈ экспоненциальное сглаживание демо (k=6.5/с)
const BOB_SPEED = 1.35; // цикл покачивания, рад/с (демо)
const BOB_AMP = 1.7; // амплитуда покачивания, % высоты телефона (демо)
const BOB_HALF = Math.PI / BOB_SPEED; // полупериод волны, с
const BOB_ZERO = BOB_HALF / 2; // нулевая точка волны: y = 0, ход вверх
const INTRO_RISE = 30; // стартовая высота интро, % высоты (демо: −0.62/2.1)
const INTRO_SCALE = 0.88; // стартовый масштаб (демо)
const SHADOW_SCALE_MIN = 0.88; // телефон вверху: тень мельче
const SHADOW_SCALE_MAX = 1.12; // телефон внизу: тень шире
const SHADOW_ALPHA_MIN = 0.55; // и мягче
const SHADOW_ALPHA_MAX = 1; // и гуще
const NUDGE_X = 6; // подвив текста навстречу интро, ед. макета

export type PhoneSceneOptions = {
  /** таймлайн горизонтальной истории; геттер — как в reveals.ts */
  containerAnimation?: (() => gsap.core.Animation | null) | gsap.core.Animation | null;
};

export function initPhoneScene(scope: HTMLElement, opts: PhoneSceneOptions = {}): () => void {
  const scene = scope.querySelector<HTMLElement>("[data-phone-scene]");
  if (!scene || prefersReducedMotion()) return () => {};

  const stage = scene.querySelector<HTMLElement>("[data-phone-stage]");
  const rig = scene.querySelector<HTMLElement>("[data-phone-rig]");
  const float = scene.querySelector<HTMLElement>("[data-phone-float]");
  const phone = scene.querySelector<HTMLElement>("[data-phone]");
  const shadow = scene.querySelector<HTMLElement>("[data-phone-shadow]");
  const shadowCore = scene.querySelector<HTMLElement>("[data-phone-shadow-core]");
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

  // Интро собирается на брейкпоинт и остаётся запаузенным: триггер входа
  // даёт play(), триггер видимости возвращает progress(0) — но только при
  // полном уходе сцены назад. fromTo-твины на позиции 0 с immediateRender
  // ставят стартовые состояния сразу при сборке.
  const buildIntro = (withNudge: boolean) => {
    const tl = gsap.timeline({ paused: true, defaults: { ease: "power2.out" } });
    tl.fromTo(
      phone,
      { yPercent: INTRO_RISE, scale: INTRO_SCALE, rotationY: -90 },
      { yPercent: 0, scale: 1, duration: APPEAR_DUR },
      0,
    );
    if (stage) tl.fromTo(stage, { autoAlpha: 0 }, { autoAlpha: 1, duration: APPEAR_DUR }, 0);
    tl.to(phone, { rotationY: 0, duration: SPIN_DUR, ease: SPIN_EASE }, SPIN_DELAY);
    // Тень появляется в момент разворота экраном к зрителю, а не на
    // подъёме: на подъёме телефон стоит ребром и отбрасывал бы тонкий
    // мазок. Обёртка тени — только появление; форму и дыхание ведёт боб
    // (прозрачности перемножаются, роли не мешают).
    if (shadow) tl.fromTo(shadow, { opacity: 0 }, { opacity: 1, duration: SPIN_DUR }, SPIN_DELAY);
    if (withNudge && text)
      tl.fromTo(text, { x: NUDGE_X * (window.innerWidth / 144) }, { x: 0, duration: 1.1 }, 0);
    return tl;
  };

  // Покачивание: полупериод sine.inOut с yoyo — синусоида без rAF-цикла.
  // Стартовая поза в DOM не пишется (immediateRender: false): до
  // пробуждения телефон стоит как в CSS, без «-1.7%» в инлайне.
  // Жизненный цикл волны: старт всегда с нулевой точки (y = 0, ход
  // вверх) — сцена оживает одним кадром с интро и телефон не дёргается;
  // стоп тоже в нулевой позе, чтобы в DOM не оставалось случайного
  // значения. Стоп до первого старта ничего не пишет.
  //
  // Тень ведёт эту же волну: телефон выше над полом — тень мельче и
  // мягче, ниже — шире и гуще. Пишем только transform/opacity (считает
  // композитор, layout не задет), поэтому тень участвует в анимации
  // без записи в стиль каждый кадр на элементы сцены.
  const buildBob = () => {
    const bob = gsap.fromTo(
      float,
      { yPercent: -BOB_AMP },
      {
        yPercent: BOB_AMP,
        duration: BOB_HALF,
        ease: "sine.inOut",
        repeat: -1,
        yoyo: true,
        paused: true,
        immediateRender: false,
      },
    );
    bob.eventCallback("onUpdate", () => {
      if (!shadowCore) return;
      // k: 0 — телефон в верхней точке парения, 1 — в нижней.
      const k = (Number(gsap.getProperty(float, "yPercent")) + BOB_AMP) / (2 * BOB_AMP);
      gsap.set(shadowCore, {
        scale: SHADOW_SCALE_MIN + (SHADOW_SCALE_MAX - SHADOW_SCALE_MIN) * k,
        opacity: SHADOW_ALPHA_MIN + (SHADOW_ALPHA_MAX - SHADOW_ALPHA_MIN) * k,
      });
    });
    let live = false;
    return {
      tween: bob,
      start: (): void => {
        bob.totalTime(BOB_ZERO);
        bob.play();
        live = true;
      },
      stop: (): void => {
        bob.pause();
        if (!live) return;
        bob.totalTime(BOB_ZERO);
        live = false;
      },
    };
  };

  const mm = gsap.matchMedia();

  mm.add("(min-width: 768px)", () => {
    if (!rig || !float || !phone) return;
    const rawCA = opts.containerAnimation;
    const ca = typeof rawCA === "function" ? rawCA() : rawCA;

    const intro = buildIntro(true);
    const bob = buildBob();

    // Единственная точка старта сцены: интро и покачивание — одним кадром.
    const st = ScrollTrigger.create({
      trigger: scene,
      containerAnimation: ca ?? undefined,
      start: "left 75%",
      onEnter: () => {
        intro.play();
        bob.start();
      },
    });

    // Скролл уже за линией старта (восстановление позиции, jump): интро
    // не догонит — сразу финальный кадр. Покачивание оживает только если
    // сцена ещё в кадре (триггер не дошёл до своего конца). На CA-триггере
    // прогресс появляется только после первого обновления контейнера,
    // поэтому на горизонтальной истории эта ветка не срабатывает: там интро
    // честно переигрывается (см. комментарий в мобильной ветке).
    if (st.progress > 0) {
      intro.progress(1);
      if (st.progress < 1) bob.start();
    }

    // Линия полного ухода сцены (форма — как у work-hover): сцена ушла
    // из кадра — волна спит в нулевой позе. Сброс интро только при уходе
    // назад: на линии входа сцена ещё четверть видна, а при въезде с
    // той стороны onEnter не стреляет — поэтому уход вперёд интро не
    // сбрасывает, при возврате телефон въезжает собранным и заново играет
    // только вход вперёд (вместе с волной).
    const stView = ScrollTrigger.create({
      trigger: scene,
      containerAnimation: ca ?? undefined,
      start: ca ? "left 100%" : "top bottom",
      end: ca ? "right 0%" : "bottom top",
      onLeave: () => bob.stop(),
      onLeaveBack: () => {
        intro.pause(0);
        bob.stop();
      },
    });

    // Tilt за курсором — только при настоящем ховере, тач не дёргает сцену.
    const listeners: Array<() => void> = [];
    if (window.matchMedia("(hover: hover)").matches) {
      const tiltX = gsap.quickTo(rig, "rotationX", { duration: TILT_DUR, ease: "power3.out" });
      const tiltY = gsap.quickTo(rig, "rotationY", { duration: TILT_DUR, ease: "power3.out" });
      // Тот же наклон — в CSS-переменные: по ним едет блик стекла
      // (home.css, .phone-front::after). Значения сырые: сглаживает сам
      // CSS — transition на transform блика той же длительности и формы,
      // что power3.out у наклона. quickTo по CSS-переменной не работает
      // (пишет 0), а обычный gsap.to на каждый mouse-move плодит твины.
      const publishTilt = (x: number, y: number): void => {
        rig.style.setProperty("--tilt-x", x.toFixed(2)); // rotationX — вверх-вниз
        rig.style.setProperty("--tilt-y", y.toFixed(2)); // rotationY — влево-вправо
      };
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
        const rx = nx * TILT_Y; // наклон по горизонтали (rotationY)
        const ry = -ny * TILT_X; // наклон по вертикали (rotationX)
        tiltY(rx);
        tiltX(ry);
        publishTilt(ry, rx);
      };
      const onLeave = () => {
        tiltX(0);
        tiltY(0);
        publishTilt(0, 0);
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
      stView.kill();
      intro.kill();
      bob.tween.kill();
      for (const fn of listeners) fn();
      rig.style.removeProperty("--tilt-x");
      rig.style.removeProperty("--tilt-y");
    };
  });

  mm.add("(max-width: 767px)", () => {
    if (!float || !phone) return;
    const intro = buildIntro(false);
    const bob = buildBob();
    // Единственная точка старта сцены: интро и покачивание — одним кадром.
    const st = ScrollTrigger.create({
      trigger: scene,
      start: "top 75%",
      onEnter: () => {
        intro.play();
        bob.start();
      },
    });
    // Скролл уже за линией старта (восстановление позиции, jump): интро
    // не догонит — сразу финальный кадр; волна оживает, только если сцена
    // ещё в кадре (здесь триггер вертикальный, прогресс известен сразу).
    if (st.progress > 0) {
      intro.progress(1);
      if (st.progress < 1) bob.start();
    }
    // Вертикальное окно видимости: сцена ушла из кадра — волна спит в
    // нулевой позе; сброс интро — только когда сцена целиком ушла вниз
    // («top 75%» ещё видна).
    const stView = ScrollTrigger.create({
      trigger: scene,
      start: "top bottom",
      end: "bottom top",
      onLeave: () => bob.stop(),
      onLeaveBack: () => {
        intro.pause(0);
        bob.stop();
      },
    });
    return () => {
      st.kill();
      stView.kill();
      intro.kill();
      bob.tween.kill();
    };
  });

  return () => {
    mm.revert();
    window.clearInterval(clockTimer);
  };
}

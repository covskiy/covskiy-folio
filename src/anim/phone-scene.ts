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
    вперёд (вместе с волной). Мобайл: та же схема вертикально; наклона за
    указателем там нет (тач), наклон даёт крен по скорости скролла.
    reduced-motion: модуль не инициализируется вовсе. */

const APPEAR_DUR = 0.95; // всплытие снизу, сек (демо)
const SPIN_DELAY = 0.5; // пауза перед разворотом, сек (демо)
const SPIN_DUR = 1.3; // разворот экраном, сек (демо)
const SPIN_EASE = "back.out(1.2)"; // «перелёт» демо (easeOutBack c=1.2)
const TILT_X = 8; // лимит наклона по вертикали от указателя, ° (демо было 7)
const TILT_Y = 12; // лимит наклона по горизонтали от указателя, ° (демо было 9)
const TILT_TOTAL_X = 14; // потолок СУММЫ (указатель + крен) по вертикали, °
const TILT_TOTAL_Y = 18; // потолок суммы по горизонтали, °
const TILT_DUR = 0.45; // ≈ экспоненциальное сглаживание демо (k=6.5/с)
const SCROLL_LEAN_MAX = 14; // предел крена по скорости скролла, ° (по диагонали)
const SCROLL_LEAN_REF = 55; // px за событие скролла — «нормальная» скорость
const SCROLL_LEAN_CURVE = 1.6; // насыщение кривой крена (как у works.ts)
const SCROLL_LEAN_IDLE = 140; // мс тишины до начала затухания крена
const SCROLL_LEAN_TAU = 300; // мс — постоянная затухания (≈0.9с до покоя)
const SCROLL_SHIFT = 1.1; // сдвиг телефона по диагонали, ед. макета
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

/** Наклон телефона: два вклада в одну цель. */
type TiltController = {
  /** Цель от указателя, ° (rotationX, rotationY). */
  aim: (rx: number, ry: number) => void;
  /** Указатель ушёл — вернуть его вклад в ноль. */
  release: () => void;
  /** Скролл встал или сцена ушла из кадра — сбросить крен. */
  resetLean: () => void;
  cleanup: () => void;
};

const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));

/** Единица макета в px: на десктопе холст 1440, на мобильном 39 — те же
    числа, что у --scale в CSS (см. constants.css). */
const layoutUnit = (): number => window.innerWidth / (window.innerWidth < 768 ? 39 : 144);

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

  // ── Наклон телефона ────────────────────────────────────────────────
  // Два вклада в одну цель: указатель (десктоп, при ховере) и крен по
  // скорости скролла (везде, где есть скролл, — в том числе тач, где
  // указателя нет). Складываются и делят quickTo: сглаживание общее, а
  // блик (--tilt-x/--tilt-y) получает их сумму. Лимиты разные: вклад
  // указателя ограничен TILT_X/TILT_Y, сумма — TILT_TOTAL_X/Y (иначе
  // крен скролла срезался бы лимитом мышиного наклона).
  const createTilt = (rig: HTMLElement): TiltController => {
    const setX = gsap.quickTo(rig, "rotationX", { duration: TILT_DUR, ease: "power3.out" });
    const setY = gsap.quickTo(rig, "rotationY", { duration: TILT_DUR, ease: "power3.out" });
    // Сдвиг телефона по диагонали: крен не только крутит, но и сдвигает —
    // плоский корпус под перспективой поворотом читается слабо, сдвиг виден
    // сразу. GSAP складывает x/y с вращением в один transform.
    const setShiftX = gsap.quickTo(rig, "x", { duration: TILT_DUR, ease: "power3.out" });
    const setShiftY = gsap.quickTo(rig, "y", { duration: TILT_DUR, ease: "power3.out" });
    // Сглаженное значение — в CSS-переменные: по ним едет блик стекла
    // (home.css, .phone-screen::after). Публикуем прямо из твина: блик
    // получает ровно те же градусы, что и корпус, в том же кадре. Сырое
    // значение из pointermove отставало на кадр: CSS-transition стартует
    // позже твина (блик «догонял» наклон).
    const publish = (): void => {
      rig.style.setProperty("--tilt-x", Number(gsap.getProperty(rig, "rotationX")).toFixed(2));
      rig.style.setProperty("--tilt-y", Number(gsap.getProperty(rig, "rotationY")).toFixed(2));
    };
    setX.tween.eventCallback("onUpdate", publish);
    setY.tween.eventCallback("onUpdate", publish);

    let aimX = 0; // вклад указателя, °
    let aimY = 0;
    let lean = 0; // вклад скролла, ° (по диагонали)
    let lastY = window.scrollY;
    let idleTimer = 0;
    let decaying = false;

    const apply = (): void => {
      // Крен по диагонали: скролл вниз → левый верхний угол отходит
      // (верх уходит назад, левая грань уходит назад), скролл вверх —
      // наоборот, правый нижний подходит. К указателю крен прибавляется;
      // общий потолок выше лимитов указателя, иначе крен срезался бы.
      setX(clamp(aimX + lean, -TILT_TOTAL_X, TILT_TOTAL_X));
      setY(clamp(aimY - lean, -TILT_TOTAL_Y, TILT_TOTAL_Y));
      // Сдвиг по той же диагонали: телефон «отстаёт» от движения контента.
      const shift = (lean / SCROLL_LEAN_MAX) * SCROLL_SHIFT * layoutUnit();
      setShiftX(shift);
      setShiftY(shift);
    };

    // Затухание крена после остановки скролла: экспонента к нулю, кадр-не-
    // зависимая (дельта тикера). Плавность возврата — общий quickTo.
    const stopDecay = (): void => {
      if (!decaying) return;
      decaying = false;
      gsap.ticker.remove(decay);
    };
    const decay = (_time: number, deltaMs: number): void => {
      lean *= Math.exp(-deltaMs / SCROLL_LEAN_TAU);
      if (Math.abs(lean) < 0.05) {
        lean = 0;
        apply();
        stopDecay();
        return;
      }
      apply();
    };
    const startDecay = (): void => {
      if (decaying) return;
      decaying = true;
      gsap.ticker.add(decay);
    };

    // Крен по скорости скролла: дельта scrollY за событие → насыщающаяся
    // величина (кривая как у works.ts). Сигнал — нативный scroll: Lenis
    // крутит нативный скролл, события текут (см. fan-out в common.ts).
    // Калибровка (headless, десктоп): дельта за событие — медленный скролл
    // ~6px, обычный ~34px, быстрый ~96–140px. Отсюда REF = 55: обычный
    // скролл даёт ~9°, быстрый — ~13°, медленный — ~2°.
    const onScroll = (): void => {
      const y = window.scrollY;
      const dy = y - lastY;
      lastY = y;
      const n = clamp(dy / SCROLL_LEAN_REF, -2, 2);
      lean = Math.sign(n) * SCROLL_LEAN_MAX * (1 - Math.exp(-Math.abs(n) * SCROLL_LEAN_CURVE));
      stopDecay();
      apply();
      window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(startDecay, SCROLL_LEAN_IDLE);
    };
    window.addEventListener("scroll", onScroll, { passive: true });

    return {
      aim: (rx: number, ry: number): void => {
        aimX = rx;
        aimY = ry;
        apply();
      },
      release: (): void => {
        aimX = 0;
        aimY = 0;
        apply();
      },
      resetLean: (): void => {
        lean = 0;
        stopDecay();
        apply();
      },
      cleanup: (): void => {
        window.removeEventListener("scroll", onScroll);
        window.clearTimeout(idleTimer);
        stopDecay();
        gsap.set(rig, { clearProps: "transform" });
        rig.style.removeProperty("--tilt-x");
        rig.style.removeProperty("--tilt-y");
      },
    };
  };

  mm.add("(min-width: 768px)", () => {
    if (!rig || !float || !phone) return;
    const rawCA = opts.containerAnimation;
    const ca = typeof rawCA === "function" ? rawCA() : rawCA;

    const intro = buildIntro(true);
    const bob = buildBob();
    const tilt = createTilt(rig);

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
      onLeave: () => {
        bob.stop();
        tilt.resetLean();
      },
      onLeaveBack: () => {
        intro.pause(0);
        bob.stop();
        tilt.resetLean();
      },
    });

    // Tilt за курсором — только при настоящем ховере, тач не дёргает сцену.
    // На таче этот вклад пустой, работает крен по скорости скролла.
    const listeners: Array<() => void> = [];
    if (window.matchMedia("(hover: hover)").matches) {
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
        tilt.aim(-ny * TILT_X, nx * TILT_Y);
      };
      const onLeave = () => tilt.release();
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
      tilt.cleanup();
    };
  });

  mm.add("(max-width: 767px)", () => {
    if (!rig || !float || !phone) return;
    const intro = buildIntro(false);
    const bob = buildBob();
    // На таче указателя нет — наклон даёт крен по скорости скролла.
    const tilt = createTilt(rig);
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
      onLeave: () => {
        bob.stop();
        tilt.resetLean();
      },
      onLeaveBack: () => {
        intro.pause(0);
        bob.stop();
        tilt.resetLean();
      },
    });
    return () => {
      st.kill();
      stView.kill();
      intro.kill();
      bob.tween.kill();
      tilt.cleanup();
    };
  });

  return () => {
    mm.revert();
    window.clearInterval(clockTimer);
  };
}

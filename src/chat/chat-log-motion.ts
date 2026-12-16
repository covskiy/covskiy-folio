// Движение диалога в окне чата: реплики, строки ответа, чипсы, прокрутка
// ленты, ожидание ответа, сброс ленты и рельс позиции. Движение самого окна
// (развернуться из плашки, свернуться) — chat-window-motion.ts.
//
// Приём один — «из-под кромки»: новое не возникает из ниоткуда, а выезжает
// из-под края (маска строки, clip реплики, нижняя кромка ленты). Направление
// различает собеседников: вопрос приходит справа, ответ и чипсы — слева. Без
// скейла и отскока — форма остаётся плоской.
//
// Правила:
// - Раскладку твин не трогает: реплика встаёт в ленту полного размера и
//   проявляется transform'ом, прозрачностью и clip-path. Сплит строк не меняет
//   ни высоту, ни ширину блока (фиксация ширины — здесь, правила пустой строки
//   — chat-window.css). Иначе раскладка меняется по ходу показа, браузер
//   подгоняет скролл ленты — тот же дефект, что был у разворачивания окна
//   (chat-window.css, .chat-window-body).
// - Реплику не прятать через visibility: лента — живая область (role="log"),
//   вставленный узел с первого кадра должен быть в дереве доступности.
// - Скрытому окну движение не нужно (ответ пришёл в закрытое окно, приветствие
//   с монтажа) — твин не создаётся, элемент остаётся в конечном состоянии.
// - reduced-motion — ноль твинов (правило проекта); линия ожидания и рельс
//   меняют состояние без движения.

import gsap from "gsap";
import { SplitText } from "gsap/SplitText";
import { prefersReducedMotion, scaleUnit } from "../anim/motion";
import { WORD_DELIMITER } from "../anim/split";

/** Длительности, секунды. */
/** Реплика пользователя: clip из-под правой кромки. */
const WIPE = 0.3;
/** Подъём одной строки ответа и разбег строк; общий разбег не дольше
    LINES_TOTAL, чтобы длинная справка не тянулась. */
const LINE = 0.45;
const LINES_EACH = 0.06;
const LINES_TOTAL = 0.3;
/** Чипсы: подъём с прозрачностью. */
const CHIPS = 0.4;
const CHIPS_EACH = 0.05;
/** Догон конца ленты. */
const SCROLL = 0.4;
/** Один активный твин догона на ленту. Нативный скролл пальцем/колесом его
    не перезаписывает: пока твин жив, он каждый кадр пишет scrollTop и спорит
    с инерцией — лента дергается и «отпрыгивает» к своей цели. */
const scrollTweens = new WeakMap<HTMLElement, gsap.core.Tween>();
/** Линия ожидания: бюджет ответа — общий бюджет LLM по умолчанию
    (LLM_TOTAL_TIMEOUT_MS, bot/config.ts); добегает, когда ответ пришёл. */
const PROGRESS = 20;
const PROGRESS_END = 0.15;
/** Кнопка отправки: стрелка уходит за кромку и возвращается слева. */
const SEND_OUT = 0.15;
const SEND_IN = 0.25;
/** Иконка «новый диалог» — один оборот. */
const SPIN = 0.5;
/** Сброс ленты: реплики уходят вниз. */
const CLEAR = 0.2;
/** Рельс: бегунок скользит за скроллом и не короче RAIL_MIN_UNITS. */
const RAIL = 0.2;
const RAIL_MIN_UNITS = 2.4;

/** Сдвиги в юнитах макета (--scale): px читаются в момент движения. */
const units = (count: number): number => count * scaleUnit();

/** Движение имеет смысл только в видимом элементе: reduced-motion или окно
    закрыто (hidden, ответ пришёл в закрытое окно) — конечное состояние уже
    стоит, твин не нужен. */
function moves(el: Element): boolean {
  return !prefersReducedMotion() && el.isConnected && el.getClientRects().length > 0;
}

/** Реплика пользователя въезжает из-под правой кромки — оттуда, куда она
    выровнена. Только clip-path: узел с первого кадра в дереве доступности. */
export function enterUserMessage(bubble: HTMLElement): void {
  if (!moves(bubble)) return;
  gsap.fromTo(
    bubble,
    { clipPath: "inset(0 0 0 100%)" },
    {
      clipPath: "inset(0 0 0 0%)",
      duration: WIPE,
      ease: "power3.out",
      clearProps: "clipPath",
    },
  );
}

/** Строки ответа поднимаются из-под масок — приём сайта (anim/lines.ts) в
    разговорном темпе. Блок к этому моменту уже в ленте: строки режет SplitText
    по фактической раскладке, по окончании сплит откатывается — DOM тот же,
    что был до него.

    Текст реплик живёт с white-space: pre-wrap, поэтому reduceWhiteSpace
    выключен: по умолчанию плагин схлопывает пробельные символы, переносы
    строк исчезли бы, и блок на время показа потерял бы абзацы. Ширина блока
    фиксируется на время сплита: пузырь сжимается по содержимому, а в сплите
    содержимое — строки блоками, и самой широкой из них не хватает до
    прежней ширины. */
export function revealAnswer(text: HTMLElement): void {
  if (!moves(text)) return;
  const bubble = text.parentElement;
  if (!bubble) return;
  bubble.style.width = `${bubble.getBoundingClientRect().width}px`;
  SplitText.create(text, {
    type: "lines",
    linesClass: "split-line",
    mask: "lines",
    wordDelimiter: WORD_DELIMITER,
    reduceWhiteSpace: false,
    onSplit: (split) => {
      const lines = (split.lines ?? []) as HTMLElement[];
      const release = (): void => {
        split.revert();
        bubble.style.removeProperty("width");
      };
      if (lines.length === 0) {
        release();
        return;
      }
      gsap.fromTo(
        lines,
        { yPercent: 102 },
        {
          yPercent: 0,
          duration: LINE,
          ease: "power3.out",
          stagger: Math.min(LINES_EACH, LINES_TOTAL / Math.max(1, lines.length - 1)),
          onComplete: release,
        },
      );
    },
  });
}

/** Ряд чипсов входит каскадом слева направо, с прозрачностью — кнопки
    доступны для Tab с первого кадра. */
export function enterChips(chips: HTMLElement): void {
  if (!moves(chips)) return;
  gsap.fromTo(
    chips.children,
    { y: units(0.8), opacity: 0 },
    {
      y: 0,
      opacity: 1,
      duration: CHIPS,
      ease: "power3.out",
      stagger: CHIPS_EACH,
      clearProps: "transform,opacity",
    },
  );
}

/** Отменить догон: палец и колесо важнее твина. На scroll слушать нельзя —
    сам твин его порождает и убил бы себя в первом же кадре. */
export function stopLogScroll(log: HTMLElement): void {
  scrollTweens.get(log)?.kill();
  scrollTweens.delete(log);
}

/** Догнать конец ленты — плавно, твином scrollTop. Мгновенно — в закрытом
    окне и под reduced-motion. Вести ли ленту, решает chat-window.ts: лента
    должна стоять у конца диалога. */
export function scrollToLogEnd(log: HTMLElement): void {
  const end = Math.max(0, log.scrollHeight - log.clientHeight);
  stopLogScroll(log);
  if (prefersReducedMotion() || log.getClientRects().length === 0) {
    log.scrollTop = end;
    return;
  }
  if (Math.abs(log.scrollTop - end) < 1) return;
  const tween = gsap.to(log, {
    scrollTop: end,
    duration: SCROLL,
    ease: "power3.out",
    overwrite: "auto",
    onComplete: () => {
      if (scrollTweens.get(log) === tween) scrollTweens.delete(log);
    },
  });
  scrollTweens.set(log, tween);
}

/** Ожидание ответа: волосная линия под шапкой растёт от правого края —
    общего края причала; быстрее в начале и добирается до конца к бюджету
    ответа. Возвращает завершение: линия добегает и гаснет. Под
    reduced-motion линия стоит целиком, пока запрос в полёте. */
export function startChatProgress(line: HTMLElement): () => void {
  const release = (): void => {
    gsap.set(line, { clearProps: "opacity,visibility,scaleX" });
  };
  if (prefersReducedMotion()) {
    gsap.set(line, { autoAlpha: 1, scaleX: 1 });
    return release;
  }
  gsap.set(line, { autoAlpha: 1 });
  gsap.fromTo(line, { scaleX: 0 }, { scaleX: 1, duration: PROGRESS, ease: "power2.out" });
  return () => {
    gsap.to(line, {
      scaleX: 1,
      duration: PROGRESS_END,
      ease: "power2.out",
      overwrite: true,
      onComplete: release,
    });
  };
}

/** Стрелка «Отправить»: уходит за правую кромку ячейки и возвращается слева —
    петля-маска, как у стрелки-приглашения hero (horizontal-story.ts). */
export function pulseSendIcon(icon: SVGElement): void {
  if (!moves(icon)) return;
  gsap
    .timeline()
    .to(icon, { xPercent: 150, duration: SEND_OUT, ease: "power2.in" })
    .set(icon, { xPercent: -150 })
    .to(icon, { xPercent: 0, duration: SEND_IN, ease: "power3.out", clearProps: "transform" });
}

/** Иконка «новый диалог» (rotate-cw) делает один оборот. */
export function spinActionIcon(icon: SVGElement): void {
  if (!moves(icon)) return;
  gsap.fromTo(
    icon,
    { rotation: 0 },
    { rotation: 360, duration: SPIN, ease: "power3.inOut", clearProps: "transform" },
  );
}

/** Сброс ленты («новый диалог»): реплики уходят вниз — в причал. onCleared —
    лента свободна: chat-window.ts заменяет её содержимое в этом колбэке. */
export function clearChatLog(log: HTMLElement, onCleared: () => void): void {
  if (!moves(log) || log.children.length === 0) {
    onCleared();
    return;
  }
  gsap.to([...log.children], {
    y: units(1.2),
    opacity: 0,
    duration: CLEAR,
    ease: "power2.in",
    onComplete: onCleared,
  });
}

// ── Рельс позиции ──────────────────────────────────────────────────────────

/** Метрики ленты — числа без DOM, чтобы собирать их литералами в тестах. */
export type LogMetrics = {
  scrollTop: number;
  clientHeight: number;
  scrollHeight: number;
};

/** Положение бегунка рельса. Бегунок — полнорельсовый элемент с origin сверху:
    scale — доля высоты рельса, y — сдвиг от верха; visible — лента
    прокручивается, иначе рельс скрыт. Бегунок не короче minThumb: у длинного
    диалога он оставался бы парой пикселей. */
export function railThumb(
  metrics: LogMetrics,
  minThumb: number,
): { visible: boolean; scale: number; y: number } {
  const { scrollTop, clientHeight, scrollHeight } = metrics;
  const maxScroll = scrollHeight - clientHeight;
  if (clientHeight <= 0 || maxScroll <= 0) return { visible: false, scale: 1, y: 0 };
  const length = Math.max(
    (clientHeight / scrollHeight) * clientHeight,
    Math.min(minThumb, clientHeight),
  );
  const progress = Math.min(1, Math.max(0, scrollTop / maxScroll));
  return { visible: true, scale: length / clientHeight, y: progress * (clientHeight - length) };
}

const railOf = (log: HTMLElement): HTMLElement | null =>
  log.parentElement?.querySelector<HTMLElement>("[data-chat-window-rail]") ?? null;
const thumbOf = (log: HTMLElement): HTMLElement | null =>
  log.parentElement?.querySelector<HTMLElement>("[data-chat-window-rail-thumb]") ?? null;

/** quickTo бегунка — по одному на окно: на скролле твин переиспользуется, а не
    пересоздаётся каждый кадр. visible — состояние рельса, чтобы не заводить
    твин видимости на каждом кадре. */
type Glide = {
  visible: boolean;
  y: ReturnType<typeof gsap.quickTo>;
  scale: ReturnType<typeof gsap.quickTo>;
};
const glides = new WeakMap<HTMLElement, Glide>();

const glideOf = (thumb: HTMLElement): Glide => {
  let glide = glides.get(thumb);
  if (!glide) {
    glide = {
      visible: false,
      y: gsap.quickTo(thumb, "y", { duration: RAIL, ease: "power3.out" }),
      scale: gsap.quickTo(thumb, "scaleY", { duration: RAIL, ease: "power2.out" }),
    };
    glides.set(thumb, glide);
  }
  return glide;
};

/** Перерисовать рельс по текущим метрикам ленты. */
function drawRail(log: HTMLElement): void {
  const rail = railOf(log);
  const thumb = thumbOf(log);
  if (!rail || !thumb) return;
  const state = railThumb(
    { scrollTop: log.scrollTop, clientHeight: log.clientHeight, scrollHeight: log.scrollHeight },
    units(RAIL_MIN_UNITS),
  );
  if (prefersReducedMotion()) {
    gsap.set(rail, { autoAlpha: state.visible ? 1 : 0 });
    gsap.set(thumb, { y: state.y, scaleY: state.scale });
    return;
  }
  const glide = glideOf(thumb);
  if (glide.visible !== state.visible) {
    glide.visible = state.visible;
    gsap.to(rail, {
      autoAlpha: state.visible ? 1 : 0,
      duration: RAIL,
      ease: "none",
      overwrite: true,
    });
  }
  if (state.visible) {
    glide.y(state.y);
    glide.scale(state.scale);
  }
}

/** Рельс после изменения содержимого ленты: реплика, чипсы, сброс — высота
    диалога меняется, бегунок перерисовывается. Скролл и resize лента
    отслеживает сама (initChatRail). */
export function syncChatRail(log: HTMLElement): void {
  drawRail(log);
}

/** Рельс позиции ленты: слушает скролл и resize ленты, рисует бегунок по
    метрикам. Возвращает teardown. Рельс и бегунок уже в разметке
    (chat-window.ts); их нет — пустой teardown. */
export function initChatRail(log: HTMLElement): () => void {
  const rail = railOf(log);
  const thumb = thumbOf(log);
  if (!rail || !thumb) return () => {};
  let frame = 0;
  const schedule = (): void => {
    frame ||= requestAnimationFrame(() => {
      frame = 0;
      drawRail(log);
    });
  };
  log.addEventListener("scroll", schedule, { passive: true });
  // Ввод пользователя отменяет догон: иначе инерция пальца спорит с твином
  // scrollTop, и после отпускания лента «отпрыгивает» обратно к концу.
  // pointerdown покрывает тач и мышь; touchstart — страховка для старых iOS.
  const cancelScroll = (): void => stopLogScroll(log);
  log.addEventListener("pointerdown", cancelScroll, { passive: true });
  log.addEventListener("touchstart", cancelScroll, { passive: true });
  log.addEventListener("wheel", cancelScroll, { passive: true });
  // окно меняет ширину — строки переползают, высота диалога меняется
  const observer = new ResizeObserver(schedule);
  observer.observe(log);
  drawRail(log);
  return () => {
    log.removeEventListener("scroll", schedule);
    log.removeEventListener("pointerdown", cancelScroll);
    log.removeEventListener("touchstart", cancelScroll);
    log.removeEventListener("wheel", cancelScroll);
    observer.disconnect();
    if (frame) cancelAnimationFrame(frame);
    stopLogScroll(log);
    gsap.killTweensOf([rail, thumb]);
  };
}

/** Teardown страницы: убить твины диалога, включая линию ожидания — она
    живёт до 20 с и держала бы отсоединённое окно в памяти. */
export function killChatLogMotion(windowEl: HTMLElement): void {
  gsap.killTweensOf(windowEl.querySelectorAll("*"));
}

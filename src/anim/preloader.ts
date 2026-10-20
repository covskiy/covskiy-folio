import gsap from "gsap";
import SplitType from "split-type";
import { prefersReducedMotion, mobileScale } from "./motion";
import { revealLines } from "./lines";
import { markIntroDone, markIntroStart, markPageReady } from "./gate";

/** Прелоадер home: сцена-слот → handoff → hero (порт kit/preloader.js,
    сокращённый: без годового стрипа, часов и journey-line — их роль
    играет слот [data-loading-scene] с duration в data-scene-duration;
    когда пользователь доделает свою анимированную сцену, он заменит
    содержимое слота и duration — модуль не меняется).

    Ходы эталона сохранены (notes/animations.md §6): перекрытие handoff
    0.42; шапка 2.5s / delay 0.5 / power3.out; такт между сценой и
    словами заголовка = 0.5·1.78; слова 1.7s / stagger 0.2 / power3.out /
    origin «50% 100%»; тэглайн stagger 0.2; мета после старта тэглайна
    +0.3·scale. Линия-прогресс стирается за время сцены с кривой стрипа
    (power4.inOut).

    Отличия от эталона (решение Фазы 3, см. PROGRESS.md): линия — ember
    (--color-accent-hot) и в конце гаснет, шторы-покрытия нет — hero
    остаётся forge, Machinery закрывать нечем. Уход сцены (0.5s fade) и
    линии (0.4s) — новые параметры, помечены «наш». */

const CFG = {
  heroSlide: { duration: 1.78 }, // такт «ручки» эталона: 0.5·него до слов
  headerFade: { duration: 2.5, delay: 0.5, ease: "power3.out" },
  stripSlideOverlap: 0.42,
  sceneExit: { duration: 0.5, ease: "power2.out" }, // наш: уход сцены
  lineFade: { duration: 0.4, ease: "power2.out" }, // наш: уход линии
  lineWipeEase: "power4.inOut", // кривая стрипа эталона
  nameWords: {
    yPercent: 102,
    duration: 1.7,
    stagger: 0.2,
    ease: "power3.out",
    transformOrigin: "50% 100%",
  },
  taglineLineStagger: 0.2,
  footerMetaAfterTaglineStart: 0.3,
};

export function initPreloader({
  onScrollUnlock,
}: { onScrollUnlock?: () => void } = {}): () => void {
  (window as unknown as Record<string, unknown>).__preloaderInitCount =
    (((window as unknown as Record<string, unknown>).__preloaderInitCount as number | undefined) ??
      0) + 1;
  const section = document.querySelector<HTMLElement>("[data-section='loading']");
  const header = document.querySelector<HTMLElement>("[data-intro-header]");
  if (!section || !header) {
    // прелоадера нет — страница готова сразу (на случай снятия секции)
    markIntroStart();
    markIntroDone();
    markPageReady();
    onScrollUnlock?.();
    return () => {};
  }

  if (prefersReducedMotion()) {
    // reduced-motion: интро пропускается целиком, но гейты и разблокировка
    // всё равно нужны — иначе меню остаётся disabled (menu.ts включает
    // бургер по onIntroDone), а page-ready не наступает.
    skipToReady(section, header);
    markIntroStart();
    markIntroDone();
    markPageReady();
    onScrollUnlock?.();
    return () => {};
  }

  markIntroStart();
  const splits: SplitType[] = [];
  const scale = mobileScale();
  // предохранитель: колбэк разблокировки обязан выстрелить один раз.
  // Без него хвост мета-строк, дожимающийся внутри того же таймлайна,
  // сдвигает его длительность и GSAP дожигает колбэк повторно
  // (каскад: bootStory ×2 → два пина → спейсер ×2, грабля Фазы 3).
  let unlocked = false;
  const unlockOnce = () => {
    if (unlocked) return;
    unlocked = true;
    finalizeDom(section);
    markIntroDone();
    onScrollUnlock?.();
    markPageReady();
  };
  const line = section.querySelector<HTMLElement>("[data-loading-base-overlay]");
  const scene = section.querySelector<HTMLElement>("[data-loading-scene]");
  const rows = [...section.querySelectorAll<HTMLElement>("[data-name-line-text]")];
  const tagline = section.querySelector<HTMLElement>("[data-loading-tagline]");
  const meta = [...section.querySelectorAll<HTMLElement>("[data-hero-meta]")];
  // сцена сообщает свою длительность атрибутом (сек); гейт по ней
  const sceneDur = Math.max(0.2, Number.parseFloat(section.dataset.sceneDuration ?? "1.6"));

  const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
  tl.addLabel("scene", 0);

  // 1) сцена: ember-линия стирается поперёк ровно за её duration
  if (line) {
    tl.fromTo(
      line,
      { scaleX: 0 },
      {
        scaleX: 1,
        duration: sceneDur * scale,
        ease: CFG.lineWipeEase,
        force3D: true,
      },
      "scene",
    );
  }

  // шапка проявляется параллельно с самого начала
  tl.to(
    header,
    {
      opacity: 1,
      duration: CFG.headerFade.duration * scale,
      delay: CFG.headerFade.delay * scale,
      ease: CFG.headerFade.ease,
    },
    0,
  );

  // 2) handoff: сцена и линия уходят, заголовок поднимается словами
  const handoff = Math.max(0.06, sceneDur * scale - CFG.stripSlideOverlap * scale);
  const nameStart = handoff + CFG.heroSlide.duration * scale * 0.5;
  const handoffAt = `scene+=${handoff}`;
  if (scene) {
    tl.to(
      scene,
      { opacity: 0, duration: CFG.sceneExit.duration * scale, ease: CFG.sceneExit.ease },
      handoffAt,
    );
  }
  if (line) {
    tl.to(
      line,
      { opacity: 0, duration: CFG.lineFade.duration * scale, ease: CFG.lineFade.ease },
      handoffAt,
    );
  }

  const words: HTMLElement[] = [];
  for (const row of rows) {
    const split = new SplitType(row, { types: "words" });
    splits.push(split);
    for (const w of split.words ?? []) {
      if (w.textContent && w.textContent.trim() !== "") words.push(w);
    }
  }
  tl.set(rows, { opacity: 1 }, `scene+=${nameStart}`);
  const nameTl = gsap.timeline({
    onComplete: () => gsap.set(words, { clearProps: "transform,transformOrigin,willChange" }),
  });
  nameTl.set(words, { willChange: "transform", force3D: true }, 0);
  nameTl.fromTo(
    words,
    {
      yPercent: CFG.nameWords.yPercent,
      opacity: 1,
      transformOrigin: CFG.nameWords.transformOrigin,
      force3D: true,
    },
    {
      yPercent: 0,
      opacity: 1,
      duration: CFG.nameWords.duration * scale,
      ease: CFG.nameWords.ease,
      stagger: CFG.nameWords.stagger * scale,
      force3D: false, // как в эталоне: origin-фаза без 3D-слоя
    },
    0,
  );
  tl.add(nameTl, `scene+=${nameStart}`);

  // 3) тэглайн (со старта слов) и мета (в хвост, как футер-мета эталона)
  if (tagline) {
    tl.add(
      revealLines([tagline], {
        scale,
        splitCollector: splits,
        staggerEach: CFG.taglineLineStagger,
        revertOnComplete: false,
      }),
      `scene+=${nameStart}`,
    );
  }
  const metaStart = tagline
    ? handoff + CFG.footerMetaAfterTaglineStart * scale + nameTl.duration()
    : nameStart;
  if (meta.length > 0) {
    tl.add(
      revealLines(meta, { scale, splitCollector: splits, revertOnComplete: false }),
      `scene+=${metaStart}`,
    );
  }

  // 4) слова доехали — страница готова: замок открывается, bootStory
  //    (шаг 4) стартует по onScrollUnlock; хвосты мета добираются сами
  const readyAt = nameStart + nameTl.duration();
  tl.call(unlockOnce, undefined, `scene+=${readyAt}`);

  return () => {
    markIntroDone();
    markPageReady();
    tl.kill();
    for (const s of splits) s.revert();
    splits.length = 0;
  };
}

/** Финальное состояние hero: machinery убрано, заголовок и тэглайн
    на месте. Хвост мета-строк НЕ трогаем: он ещё летит внутри этого же
    таймлайна — killTweensOf вырвал бы живые твины, таймлайн ужался бы и
    GSAP дожигал бы колбэк разблокировки второй раз (грабля Фазы 3).
    Твины меты сами доезжают до целевого состояния. */
function finalizeDom(section: HTMLElement) {
  // Тема hero становится непрозрачной: transparent нужна только
  // прелоадеру (шапка fade'ом проявляется поверх hero). Без этого при
  // горизонтальном уходе панели её тёмный фон просвечивает сквозь
  // прозрачную шапку — первый кадр выглядит лежащим ПОВЕРХ рельса,
  // тогда как остальные проходят под ним (находка пользователя).
  // forge совпадает с фоном hero — на первом экране вид не меняется.
  section.dataset.headerBg = "var(--color-forge)";
  const scene = section.querySelector<HTMLElement>("[data-loading-scene]");
  const line = section.querySelector<HTMLElement>("[data-loading-base-overlay]");
  const rows = [...section.querySelectorAll<HTMLElement>("[data-name-line-text]")];
  const tagline = section.querySelector<HTMLElement>("[data-loading-tagline]");
  if (scene) scene.style.display = "none";
  if (line) line.style.display = "none";
  gsap.set(rows, { opacity: 1, clearProps: "transform" });
  // Контейнерам opacity остаётся инлайном: clearProps вернул бы
  // CSS-старт (opacity 0 в anim.css), у этих хуков нет data-line-ready.
  if (tagline) gsap.set(tagline, { opacity: 1 });
  for (const el of section.querySelectorAll<HTMLElement>("[data-hero-meta]")) {
    gsap.set(el, { opacity: 1 });
  }
}

/** reduced-motion: интро пропускается целиком, страница сразу готова. */
function skipToReady(section: HTMLElement, header: HTMLElement) {
  finalizeDom(section);
  gsap.set(header, { opacity: 1 });
}

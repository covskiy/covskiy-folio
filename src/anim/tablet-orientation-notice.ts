/** Планшетный notice «поверните экран» (порт TabletOrientationNotice
    эталона): в портрете 768–1024px CSS показывает оверлей
    (components/tablet-orientation-notice.css), модуль держит замок
    скролла, чтобы страница под ним не езжала. Сам элемент JS не трогает
    — показ/скрытие целиком на media-query, в JS живёт только замок
    (единый владелец — scroll-lock.ts). */
import { setScrollLocked } from "./scroll-lock";

/** Тот же запрос, что и CSS-правило показа: рассинхрон нельзя допускать —
    замок обязан совпадать с видимостью заглушки. */
const QUERY = "(min-width: 768px) and (max-width: 1024px) and (orientation: portrait)";

/** Единый matchMedia условия notice. Потребитель — home.ts: интро не
    стартует, пока заглушка показана (см. ветку ожидания там). */
export const tabletNoticeMq = window.matchMedia(QUERY);

export function initTabletOrientationNotice(): (() => void) | undefined {
  // Guard для dev/palette.html: common.ts живёт на всех страницах,
  // а разметка notice есть не везде — без неё замок не нужен.
  if (!document.querySelector(".tablet-orientation-notice")) return undefined;

  let locked = false;

  const sync = (): void => {
    const matches = tabletNoticeMq.matches;
    if (matches === locked) return;
    locked = matches;
    setScrollLocked(matches);
  };
  sync();
  tabletNoticeMq.addEventListener("change", sync);

  // Протокол teardown общий с остальными модулями: pagehide без
  // bfcache-persisted прогоняет cleanup (возврат по bfcache состояние
  // не трогает — страница оживает как была).
  return () => {
    tabletNoticeMq.removeEventListener("change", sync);
    if (locked) setScrollLocked(false);
  };
}

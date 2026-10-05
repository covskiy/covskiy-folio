/** Блокировка скролла (порт kit/scroll-lock.js): overflow на html/body
    на время прелоадера и будущих оверлеев + pub/sub для подписчиков.
    Единственный владелец «замка»: модули зовут setScrollLocked, Lenis
    слушает onScrollLockChange (связка в common.ts) — прямой зависимости
    между ними нет. */

const subscribers = new Set<(locked: boolean) => void>();

export const onScrollLockChange = (fn: (locked: boolean) => void): (() => void) => {
  subscribers.add(fn);
  return () => subscribers.delete(fn);
};

export function setScrollLocked(locked: boolean): void {
  document.documentElement.style.overflow = locked ? "hidden" : "";
  document.body.style.overflow = locked ? "hidden" : "";
  if (locked) {
    document.documentElement.style.overscrollBehavior = "none";
  } else {
    document.documentElement.style.removeProperty("overscroll-behavior");
  }
  for (const fn of subscribers) fn(locked);
}

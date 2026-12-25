/** Блокировка скролла: overflow на html/body + pub/sub для подписчиков.
    Единственный владелец «замка»: модули зовут setScrollLocked, Lenis
    слушает onScrollLockChange (связка в common.ts) — прямой зависимости
    между ними нет.

    Владельцы: один замок может держать несколько модулей (заставка, меню,
    полноэкранное окно чата). Разблокировка снимает только своего владельца;
    html/body и подписчики меняются, только когда владельцев не осталось.
    Старые вызовы без owner работают в общем владельце "legacy". */

const subscribers = new Set<(locked: boolean) => void>();
const owners = new Set<string>();
let applied = false;

export const onScrollLockChange = (fn: (locked: boolean) => void): (() => void) => {
  subscribers.add(fn);
  return () => subscribers.delete(fn);
};

export function setScrollLocked(locked: boolean, owner = "legacy"): void {
  if (locked) owners.add(owner);
  else owners.delete(owner);

  const next = owners.size > 0;
  if (next === applied) return;
  applied = next;

  document.documentElement.style.overflow = next ? "hidden" : "";
  document.body.style.overflow = next ? "hidden" : "";
  if (next) {
    document.documentElement.style.overscrollBehavior = "none";
  } else {
    document.documentElement.style.removeProperty("overscroll-behavior");
  }
  for (const fn of subscribers) fn(next);
}

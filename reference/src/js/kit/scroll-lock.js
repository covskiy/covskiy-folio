/** Блокировка скролла: overflow на html/body + подписчики уведомляются. */
const subscribers = new Set();

export const onScrollLockChange = (fn) => {
  subscribers.add(fn);
  return () => subscribers.delete(fn);
};

export function setScrollLocked(locked) {
  document.documentElement.style.overflow = locked ? "hidden" : "";
  document.body.style.overflow = locked ? "hidden" : "";
  if (locked) {
    document.documentElement.style.overscrollBehavior = "none";
  } else {
    document.documentElement.style.removeProperty("overscroll-behavior");
  }
  for (const fn of subscribers) fn(locked);
}

/** Линия старта CA-триггера: ScrollTrigger с containerAnimation
    стреляет только при движении контейнера. Элемент, уже стоящий на
    своей линии старта в момент армирования (первый кадр горизонтальной
    истории — он статичен относительно вьюпорта), такой триггер не
    дождётся: модуль отвечает на вопрос «прошёл ли элемент линию
    старта прямо сейчас», владелец решения — армящий модуль. */

export function pastHorizontalStart(el: HTMLElement, start: string): boolean {
  const m = /^left\s+([\d.]+)%$/.exec(start.trim());
  if (!m) return false;
  const line = window.innerWidth * (parseFloat(m[1]) / 100);
  return el.getBoundingClientRect().left <= line;
}

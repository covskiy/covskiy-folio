/** Копирование контактов футера: кнопки [data-copy-contact] пишут своё
    значение в буфер обмена. Чистый DOM, без GSAP — как underline.ts.
    Обратная связь: класс .is-copied на кнопке (плашка «Скопировано» в CSS)
    + aria-label «Скопировано» на 1.5с; таймеры снимаются при teardown. */

const COPIED_LABEL = "Скопировано";
const COPIED_DURATION = 1500;

async function copyText(value: string): Promise<boolean> {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      // https (localhost считается secure) — Clipboard API упал, фолбэк ниже
    }
  }
  // Фолбэк для не-secure контекстов и старых браузеров: временный textarea
  const area = document.createElement("textarea");
  area.value = value;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  area.remove();
  return ok;
}

export function initCopyContacts(root: ParentNode = document): () => void {
  const buttons = [...root.querySelectorAll<HTMLButtonElement>("[data-copy-contact]")];
  if (buttons.length === 0) return () => {};

  const timers = new Set<ReturnType<typeof setTimeout>>();

  const flash = (btn: HTMLButtonElement): void => {
    const originalLabel = btn.getAttribute("aria-label") ?? "";
    btn.classList.add("is-copied");
    btn.setAttribute("aria-label", COPIED_LABEL);
    const timer = setTimeout(() => {
      btn.classList.remove("is-copied");
      btn.setAttribute("aria-label", originalLabel);
      timers.delete(timer);
    }, COPIED_DURATION);
    timers.add(timer);
  };

  const onClick = (e: Event): void => {
    const btn = e.currentTarget as HTMLButtonElement;
    const value = btn.getAttribute("data-copy-contact");
    if (!value) return;
    void copyText(value).then((ok) => {
      if (ok) flash(btn);
    });
  };

  for (const btn of buttons) btn.addEventListener("click", onClick);

  return () => {
    for (const btn of buttons) btn.removeEventListener("click", onClick);
    for (const t of timers) clearTimeout(t);
    timers.clear();
  };
}

/**
 * Стаб window.matchMedia для jsdom-тестов: jsdom его не реализует, а gsap
 * при registerPlugin(ScrollTrigger) читает его через gsap.matchMedia()
 * (адаптив-ветка в ScrollTrigger.enable) — регистрация плагина падала
 * при импорте модуля, тянущего ScrollTrigger.
 *
 * Стаб всегда отвечает «не сматчено»; идентичный запрос даёт один и тот
 * же объект (как в браузере). Тестам, которым нужен настоящий брейкпоинт,
 * придётся подменить window.matchMedia самостоятельно.
 */
type MediaListener = (event: MediaQueryListEvent) => void;

if (typeof window !== "undefined" && typeof window.matchMedia !== "function") {
  const cache = new Map<string, MediaQueryList>();

  window.matchMedia = ((query: string): MediaQueryList => {
    const cached = cache.get(query);
    if (cached) return cached;

    const listeners = new Set<MediaListener>();
    const mql = {
      matches: false,
      media: query,
      onchange: null as MediaListener | null,
      addEventListener: (_: string, handler: MediaListener) => listeners.add(handler),
      removeEventListener: (_: string, handler: MediaListener) => listeners.delete(handler),
      addListener: (handler: MediaListener) => listeners.add(handler),
      removeListener: (handler: MediaListener) => listeners.delete(handler),
      dispatchEvent: () => false,
    };
    cache.set(query, mql as unknown as MediaQueryList);
    return mql as unknown as MediaQueryList;
  }) as typeof window.matchMedia;
}

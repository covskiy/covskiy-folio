# ТЗ на ребилд — khanhnguyen.design (vite MPA + GSAP)

Рамка: воссоздать визуальную и поведенческую оболочку на своём стеке.
Параметры поведения — в [animations.md](animations.md), токены — ниже.
Ассеты-оригиналы (фото, шрифты PP) не копируем в публичное — на этапе обучения
ссылаемся на локальные копии/аналоги.

## 1. Токены (извлечённые)

```css
:root {
  --scale: calc(100vw / 144);            /* мобайл: /39 (см. initHorizontalScroll) */
  --font-sans: "PP Neue Montreal", ...;  /* замена: напр. "Inter Tight"/"Archivo" */
  --font-serif: "PP Editorial Old", serif; /* замена: напр. "Playfair Display"/"Source Serif" */
  --spacing: calc(.4 * var(--scale));
  --text-sm:  calc(1.4 * var(--scale));  --text-base: calc(1.6 * var(--scale));
  --text-lg:  calc(1.8 * var(--scale));  --text-xl:  calc(2 * var(--scale));
  --text-2xl: calc(2.4 * var(--scale));
  --name-fs: calc(18.1 * var(--scale));  --year-slot: calc(18.1 * var(--scale));
  --list-fs: calc(6.4 * var(--scale));   --display-fs: calc(3.2 * var(--scale));
  --cta-fs: calc(2.3 * var(--scale));    --vg: calc(4.8 * var(--scale));
  --portrait-w: calc(29.4 * var(--scale)); --portrait-h: calc(39.2 * var(--scale));
  --client-row-height: calc(5.04 * var(--scale));
  --ease-out: cubic-bezier(0, 0, .2, 1);
  /* палитра из переходов/меню: #262220, #3A3632, #2e2b28, #edeae6, #faf9f6,
     #f3eee8, #5a524d */
}
/* брейкпоинты CSS: 40/48/64/80/96rem (+768/1024px JS-развилка) */
```

## 2. Архитектура rebuild

```
rebuild/
  index.html  about.html  works.html
  works/evo-money.html  works/plant-tag.html
  works/swisshaus.html  works/betahaus.html
  src/styles/{tokens,base,components,sections}.css
  src/js/
    lib/{lenis-setup,split-lines,line-reveal,image-reveal,link-underline,
         header-theme,menu-icon,scroll-lock,intro-gate}.js   ← будущий kit/
    pages/{home,about,works,work-detail}.js
  public/assets/  ← на этапе обучения — локальные копии/заглушки
```

Порядок работ на страницу: статика/сетка → токены+шрифты-аналоги →
line-reveal система → скролл-триггеры → прелоадер → меню → переходы → полировка.

## 3. Компоненты в kit (приоритет)

1. **line-reveal** — маски строк + SplitType, дефолты yPercent 102 / 1.7s /
   power3.out / stagger 0.07; desktop containerAnimation "left 80%", mobile
   "top 80%"; mobileScale 0.86; reduced-motion ветка
2. **image-reveal** — clip-path шторка 0.7s power2.out + xPercent −10→0 @0.2
3. **link-underline** — CSS ::after анимации + data-фазы (без GSAP)
4. **header-theme** — data-атрибуты секций + хит-тест + CSS vars
5. **menu-icon bars** — attr-морф двух rect (2s power2.out open, 0.7s close)
6. **scroll-lock** — overflow html/body + подписчики
7. **intro-gate** — 3 очереди (start/done/page-ready) с микротаск-флашем
8. **page-transition** — WebGL диссолв (noise 5.0, edge 0.185; 1.5→−0.75,
   0.85s power1.in), цвет по маршруту; можно упростить до CSS-шторки
9. **horizontal-story** — pin+scrub, ease none, end += track+vh, спец-сцена
   more-work (rect cover-scale, якорь 0.35)
10. **preloader** — слот-машина года 2013→now (2.85s power4.inOut), handoff
    0.42s, имя words 1.7/0.2 power3.out, шапка 2.5s/0.5s power3.out

## 4. Верификация (фаза 6)

- Сравнение скриншотов оригинал/rebuild: 1440/768/390, шаги скролла, состояния
  меню открыто/закрыто; чек-лист: прелоадер, line-reveal'ы, hover work-пунктов,
  тема шапки по секциям, горизонтальный пин, переход страниц (диссолв),
  блокировка скролла в меню/интро.
- Медиа (видео секций) поднимаются interaction'ом — в rebuild заменить на
  свои заглушки, поведение (scale 1.2 + autoAlpha) сохранить.

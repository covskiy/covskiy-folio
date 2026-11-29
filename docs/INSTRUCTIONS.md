# Инструкция по замене SVG placeholders

## Общая информация

В проекте обнаружено 32 слота для замены SVG placeholders, распределённых по 7 категориям. Каждая категория имеет свои технические требования и спецификации.

---

## Категории слотов и замена

### 1. Hero-portrait (1 слот)

**Локация**: `index.html` — заголовочная секция

**Как заменить**:

1. Найти `div[data-hero-portrait]`
2. Заменить на SVG-изображение 128×128px
3. Добавить атрибуты доступности: `role="img" aria-label="Аватар портфолио"`
4. Сохранить прозрачный фон для адаптивности

**Пример**:

```html
<!-- Заменить -->
<div data-hero-portrait class="bg-placeholder"></div>

<!-- На -->
<svg role="img" class="hero-portrait" viewBox="0 0 128 128" aria-label="Аватар портфолио">
  <!-- SVG контент -->
</svg>
```

### 2. Work-preview (1 слот)

**Локация**: `works-games.html` — превью главного проекта

**Как заменить**:

1. Найти `div[data-work-preview]`
2. Заменить на WebP-изображение 1440×768px
3. Обернуть в контейнер с `data-bg-slot`
4. Добавить lazy loading для оптимизации

**Пример**:

```html
<!-- Заменить -->
<div data-work-preview class="bg-placeholder"></div>

<!-- На -->
<div class="work-preview" data-bg-slot>
  <img src="/src/assets/work-games-preview.webp" alt="Превью проекта игры" loading="lazy" />
</div>
```

### 3. Works-cards (5 слотов)

**Локации**: `works-games.html`, `works-web.html`, `works-mobile.html` — по 1-2 карточки на страницу

**Как заменить**:

1. Найти `div[data-work-card-image]`
2. Заменить на WebP-изображение 400×300px
3. File naming: `work-[slug]-card.webp`
4. Оптимизировать до 75% качества для скорости загрузки

**Пример**:

```html
<!-- Заменить -->
<div data-work-card-image class="bg-placeholder"></div>

<!-- На -->
<div class="work-card-image" data-bg-slot>
  <img src="/src/assets/work-games-card.webp" alt="Скриншот проекта игры" loading="lazy" />
</div>
```

### 4. About-portrait (1 слот)

**Локация**: `about.html` — раздел о себе

**Как заменить**:

1. Найти `div[data-about-portrait]`
2. Заменить на WebP-изображение 320×320px
3. Сохранить пропорции 1:1
4. File naming: `about-portrait.webp`

**Пример**:

```html
<!-- Заменить -->
<div data-about-portrait class="bg-placeholder"></div>

<!-- На -->
<div class="about-portrait" data-bg-slot>
  <img src="/src/assets/about-portrait.webp" alt="Фото для раздела о себе" loading="lazy" />
</div>
```

### 5. Service-bg (3 слота)

**Локации**: `works-web.html`, `works-mobile.html`, `works-design.html` — фоновые изображения услуг

**Как_replace**:

1. Найти `div[data-service-bg]`
2. Заменить на WebP-изображение 1440×400px
3. Сделать изображение полупрозрачным/бледным
4. File naming: `service-[slug]-bg.webp`

**Пример**:

```html
<!-- Заменить -->
<div data-service-bg class="bg-placeholder"></div>

<!-- На -->
<div class="service-bg" data-bg-slot>
  <img
    src="/src/assets/service-web-bg.webp"
    alt="Фоновое изображение для веб-разработки"
    loading="lazy"
    style="opacity: 0.3;"
  />
</div>
```

### 6. Format-slots (15 слотов)

**Локации**:

- `works-games.html` — 7 логотипов платформ
- `works-web.html` — 4 логотипа технологий
- `works-mobile.html` — 3 логотипа платформ
- `works-design.html` — 1 логотип сервиса

**Как_replace**:

1. Найти `div[data-format-slot]`
2. Заменить на SVG с `currentColor`
3. File naming: `format-[slug].svg`
4. Задать правильный viewBox

**Пример**:

```html
<!-- Заменить -->
<div data-format-slot class="bg-placeholder"></div>

<!-- На -->
<svg role="img" class="format-slot" viewBox="0 0 24 24" aria-label="Логотип Steam">
  <!-- SVG контент сcurrentColor -->
</svg>
```

### 7. Case-galleries (6 слотов)

**Локации**:

- `works-games.html` — 3 изображения кейсов
- `works-web.html` — 2 изображения кейсов
- `works-mobile.html` — 1 изображение кейса

**Как_replace**:

1. Найти `div[data-case-image]`
2. Заменить на WebP-изображение 480×360px
3. File naming: `case-[index].webp`
4. Добавить lazy loading

**Пример**:

```html
<!-- Заменить -->
<div data-case-image class="bg-placeholder"></div>

<!-- На -->
<div class="case-image" data-bg-slot>
  <img src="/src/assets/case-1.webp" alt="Кейс проекта" loading="lazy" />
</div>
```

---

## Процесс замены по шагам

### Шаг 1: Подготовка изображений

1. Определите формат (SVG/WebP) согласно категории
2. Создайте изображения требуемых размеров
3. Оптимизируйте через соответствующие инструменты:
   - SVG: `npx svgo --multipass`
   - WebP: `cwebp -q 85 -m 6 -mt -pass 6`

### Шаг 2: Файловая структура

```bash
src/assets/
├── about-portrait.webp
├── work-games-preview.webp
├── work-games-card.webp
├── work-web-card.webp
├── work-mobile-card.webp
├── service-web-bg.webp
├── service-mobile-bg.webp
├── service-design-bg.webp
├── format-steam.svg
├── format-playstation.svg
├── format-xbox.svg
├── format-nintendo.svg
├── format-windows.svg
├── format-android.svg
├── format-ios.svg
├── format-react.svg
├── format-vue.svg
├── format-angular.svg
├── format-nodejs.svg
├── format-nextjs.svg
├── format-nuxt.svg
├── case-1.webp
├── case-2.webp
├── case-3.webp
├── case-4.webp
├── case-5.webp
├── case-6.webp
```

### Шаг 3: Массовая замена

Используйте Node.js скрипт для автоматической замены всех слотов:

```javascript
// replace-images.js
const fs = require("fs");
const path = require("path");

const files = [
  "index.html",
  "about.html",
  "works-games.html",
  "works-web.html",
  "works-mobile.html",
  "works-design.html",
];

const replacements = {
  "data-hero-portrait": {
    from: '<div data-hero-portrait class="bg-placeholder"></div>',
    to: '<svg role="img" class="hero-portrait" viewBox="0 0 128 128" aria-label="Аватар портфолио">...</svg>',
  },
  "data-work-preview": {
    from: '<div data-work-preview class="bg-placeholder"></div>',
    to: '<div class="work-preview" data-bg-slot><img src="/src/assets/work-games-preview.webp" alt="Превью проекта игры" loading="lazy"></div>',
  },
  // ... остальные замены
};

files.forEach((file) => {
  const content = fs.readFileSync(file, "utf8");
  let updated = content;

  Object.entries(replacements).forEach(([selector, replacement]) => {
    updated = updated.replace(replacement.from, replacement.to);
  });

  fs.writeFileSync(file, updated);
});
```

### Шаг 4: Удаление неиспользуемых файлов

После успешной замены:

1. Удалите `src/assets/placeholders/` директорию
2. Удалите импорт `work-cover.css` из `src/pages/styles.ts`
3. Удалите файл `src/css/components/work-cover.css`

### Шаг 5: Проверка и оптимизация

1. Запустите `npm run build` — проверка на ошибки
2. Запустите `npm run preview` — визуальная проверка
3. Сделайте скриншоты всех страниц:
   - Desktop: 1440px, 1024px, 768px
   - Mobile: 390px, 414px, 360px
4. Запустите линтеры: `npm run lint`, `npm run typecheck`

---

## Чек-лист замены

### Перед началом работы

- [ ] Резервное копирование файлов
- [ ] Изучение документации `docs/ASSETS.md`
- [ ] Подготовка всех изображений

### Во время работы

- [ ] Заменены все 32 слота
- [ ] Соответствуют размеры изображений
- [ ] Добавлены атрибуты доступности
- [ ] Файловые naming conventions соблюдены

### После завершения

- [ ] Все тесты проходят
- [ ] Визуально всё корректно отображается
- [ ] Производительность в порядке
- [ ] Линтеры без ошибок
- [ ] Удалены старые файлы и импорты

---

## Тестирование

### Ручная проверка

1. Откройте все страницы в разных браузерах
2. Проверьте адаптивность на мобильных устройствах
3. Убедитесь, что все изображения загрузились
4. Проверьте корректность отображения SVG

### Автоматизированные тесты

```bash
# Проверка всех HTML файлов на presence of data-* attributes
grep -r "data-" src/pages/*.html

# Проверка отсутствия старых placeholder
grep -r "bg-placeholder" src/pages/*.html

# Проверка оптимизации изображений
ls -la src/assets/ | grep -E "(webp|svg)" | head -10
```

---

## Общие советы

1. **Начинайте с hero-portrait** — он самый простой и будет виден сразу
2. **Работайте по одной категории** — сначала замените все format-slots, потом case-galleries и т.д.
3. **Проверяйте после каждой страницы** — используйте `npm run preview` после изменений
4. **Используйте Git** — делайте коммиты после каждой успешной категории
5. **Не спешите с удалением** — убедитесь, что все работает перед удалением старых файлов

---

## Контакты для вопросов

При возникновении вопросов:

1. Сначала проверьте `docs/ASSETS.md` — основные принципы
2. Затем посмотрите `docs/INSTRUCTIONS.md` — конкретные шаги
3. Если остались вопросы — свяжитесь с командой проекта

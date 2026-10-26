# Технические правила замены SVG placeholders

## Общие принципы

### 1. Стандарты форматов

- **SVG**: единственный поддерживаемый формат для векторной графики
- **WebP**: основной формат для растровых изображений (см. раздел 3)
- **Градиенты**: только линейные (linear-gradient), 2-3 цвета max
- **Анимации**: ограниченные, только через CSS анимации для плавности (прозрачность, масштаб)

### 2. Оптимизация изображений

- **SVG**: через `npx svgo --multipass` для удаления:
  - XML-деклараций
  - Закомментированных альтернативных версий
  - Дублирующих ID (кроме используемых через `url(#...)`)
  - Лишних атрибутов
- **WebP**: инструмент `cwebp` с настройками:
  ```bash
  cwebp -q 85 -m 6 -mt -pass 6 -metadata all input.png -o output.webp
  ```

### 3. Цветовая палитра

- **Фоновые изображения**: 3-4 варианта для адаптации под слои CSS:
  - `--bg-primary` — для `pages` слоя
  - `--bg-secondary` — для `components` слоя
  - `--bg-tertiary` — для `base` слоя
- **Текстовые SVG**: `currentColor` + контраст ≥ 4.5:1
- **Градиенты**: переходы между основными цветами токенов CSS

### 4. Атрибуты доступности

- **SVG**: обязательные `role="img"` + `aria-label`
- **WebP**: текстовые alternatives через `alt=""` в `div[data-bg-slot]`
- **Ссылки на ресурсы**: только абсолютные пути `/src/assets/...`

---

## Слоты для замены (7 категорий)

### 1. Hero-portrait (аватар портфолио)

- **HTML**: `div[data-hero-portrait]` в `index.html`
- **Размер**: 128×128px
- **Формат**: SVG с прозрачным фоном
- **Стандарты**:
  - минимальные градиенты
  - высокий контраст на тёмном фоне
  - `viewBox="0 0 128 128"` для масштабирования

### 2. Work-preview (превью проектов)

- **HTML**: `div[data-work-preview]` в `works-*`.html
- **Размер**: 1440×768px (16:9)
- **Формат**: WebP с сохранением качества
- **Стандарты**:
  - только лаконичные изображения
  - минимум текста (для интернационализации)
  - file naming: `work-[slug]-preview.webp`

### 3. Works-cards (карточки проектов)

- **HTML**: `div[data-work-card-image]` в `works-*.html`
- **Размер**: 400×300px (4:3)
- **Формат**: WebP с `q=75` для ускорения загрузки
- **Стандарты**:
  - уникальные для каждого проекта
  - file naming: `work-[slug]-card.webp`

### 4. About-portrait (фото для раздела о себе)

- **HTML**: `div[data-about-portrait]` в `about.html`
- **Размер**: 320×320px
- **Формат**: WebP (фото) или SVG (графика)
- **Стандарты**:
  - пропорции 1:1
  - file naming: `about-portrait.webp`

### 5. Service-bg (фоновые изображения услуг)

- **HTML**: `div[data-service-bg]` в `works-*.html`
- **Размер**: 1440×400px (3.6:1)
- **Формат**: WebP с оптимизацией под фон
- **Стандарты**:
  - высокая прозрачность/бледность
  - file naming: `service-[slug]-bg.webp`
  - CSS классы с вариациями прозрачности

### 6. Format-slots (логотипы форматов)

- **HTML**: `div[data-format-slot]` в `works-*.html`
- **Размер**: адаптивный через `width: 100%`
- **Формат**: SVG с `currentColor`
- **Стандарты**:
  - `viewBox="0 0 [width] [height]"`
  - file naming: `format-[slug].svg`
  - контраст на любом фоне

### 7. Case-galleries (галереи кейсов)

- **HTML**: `div[data-case-image]` в `works-*.html`
- **Размер**: 480×360px (4:3)
- **Формат**: WebP
- **Стандарты**:
  - file naming: `case-[index].webp`
  - атрибуты loading="lazy"

---

## Процесс замены

### Шаг 1: Подготовка изображений

1. Выберите формат (SVG/WebP) согласно слоту
2. Оптимизируйте через соответствующие инструменты
3. Проверьте размеры и пропорции
4. Добавьте необходимые атрибуты доступности

### Шаг 2: Разметка

1. Замените placeholder на:
   ```html
   <!-- Для SVG -->
   <svg
     role="img"
     class="[class]"
     fill="currentColor"
     viewBox="0 0 [width] [height]"
     aria-label="[description]"
   >
     ...
   </svg>

   <!-- Для WebP -->
   <div class="[class]" data-bg-slot>
     <img src="/src/assets/[file].webp" alt="[description]" loading="lazy" />
   </div>
   ```

### Шаг 3: Стили

1. CSS классы соответствуют именам слотов
2. Размеры задаются через `width`/`height` или контейнер
3. Для фоновых изображений: `background-size: cover; background-position: center;`

### Шаг 4: Удаление старых файлов

1. Удалите заменённые SVG из `src/assets/placeholders/`
2. Удалите неиспользуемые CSS классы
3. Обновите `.gitignore` при необходимости

### Шаг 5: Проверка

1. `npm run build` → проверка ошибок сборки
2. `npm run preview` → визуальная проверка страниц
3. Headless Chrome → скриншоты всех слотов
4. Линтеры: `npm run lint`, `npm run typecheck`

---

## Требования к качеству

### Визуальные стандарты

- **Резкость**: чёткие контуры без размытия
- **Цвета**: соответствие токенам CSS
- **Прозрачность**: для фоновых изображений
- **Совместимость**: display: flex/grid блоки

### Технические стандарты

- **Размер файлов**: SVG < 10KB, WebP < 200KB
- **Адаптивность**: работоспособность на всех экранах
- **Кеширование**: корректные заголовки Cache-Control
- **Загрузка**: lazy loading для изображений

### Проверки перед коммитом

- [ ] Все слоты заменены без遗漏
- [ ] Оптимизация всех изображений
- [ ] Проверка в разных браузерах
- [ ] Тесты сборки проходят
- [ ] Линтеры без ошибок
- [ ] Стили соответствуют архитектуре

---

## Автоматизация

### Скрипты оптимизации

```bash
# SVG оптимизация
npx svgo --multipass --config svgo.config.js src/assets/*.svg

# WebP оптимизация
find src/assets -name "*.png" -exec cwebp -q 85 -m 6 -mt -pass 6 -metadata all {} -o {}.webp \;

# Проверка размеров
grep -r "data-" src/pages/*.html
```

### Pre-commit проверки

- `oxlint` для XML/SVG валидации
- `oxfmt` для форматирования HTML
- Проверка file naming conventions

---

## Удаление work-cover.css

После полной замены всех слотов с `work-cover`:

1. Удалите импорт из `src/pages/styles.ts`:
   ```typescript
   // ❌ удалить
   import "../css/components/work-cover.css";
   ```
2. Удалите файл `src/css/components/work-cover.css`
3. Запустите `npm run typecheck` — ошибок быть не должно

// Шрифтовая пара (выбор сделан на dev/palette.html): акцидентная
// Russo One + текстовая Onest. Обе OFL,
// self-host через npm; index.css несет все сабсеты с unicode-range —
// кириллица подгружается сама, лишние сабсеты браузер не качает.
// Вес display фиксирует --font-weight-display (faux bold запрещён).
//
// Файл — статическая точка подключения стилей: его импортируют ВСЕ
// точки входа страниц. Стили и шрифты обязаны быть в статическом графе
// (а не в общем чанке с GSAP): build.cssCodeSplit отдаёт CSS асинхронного
// чанка в рантайме — вспышка неоформленного текста, а @font-face с
// font-display: swap успевает отрисоваться фолбэком (заставка стартует
// раньше бандла с GSAP — она не должна ждать шрифт, но и не должна видеть
// его фолбэк).
import "@fontsource/russo-one";
import "@fontsource-variable/onest";

// Порядок слоёв объявлен в layers.css — он и задаёт старшинство:
// reset, constants, tokens, base, components, pages.
import "../css/layers.css";
import "../css/reset.css";
import "../css/constants.css";
import "../css/tokens.css";
import "../css/base.css";
import "../css/components/header.css";
import "../css/components/panel.css";
import "../css/components/work-cover.css";
import "../css/components/footer.css";
import "../css/components/anim.css";
import "../css/components/menu.css";
import "../css/components/transition.css";
import "../css/components/tablet-orientation-notice.css";

// Чат: плашка-приглашение home и внутренние страницы (слой компонентов,
// токены сайта). Стили окна справки сюда не входят: chat-window.css
// импортирован в src/chat/chat-window.ts и приезжает его ленивым чанком
// по первому клику (chat-invite-mount.ts) — до клика окна нет.
import "../chat/chat-home.css";

// Dev-only страница свотчей акцента (dev/palette.html). Общей сборки нет:
// только цепочка слоёв CSS и собственные стили страницы. Шрифтовая пара
// подключена в common.ts и здесь наследуется, как на всех страницах.
import "./styles";
import "./common";
import "../css/pages/palette.css";

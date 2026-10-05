import "./common";
import "../css/pages/home.css";
import { initPreloader } from "../anim/preloader";
import { prefersReducedMotion } from "../anim/motion";
import { setScrollLocked } from "../anim/scroll-lock";

// Прелоадер держит страницу до конца интро: overflow-замок ставится
// здесь, Lenis уже создан заблокированным в common.ts (единый владелец
// замка — scroll-lock.ts). По завершении прелоадер открывает замок —
// подписчики (в т.ч. будущая bootStory горизонтальной истории, шаг 4)
// срабатывают по scroll-lock/onScrollLockChange и onIntroDone.
if (!prefersReducedMotion()) setScrollLocked(true);

initPreloader({
  onScrollUnlock: () => setScrollLocked(false),
});

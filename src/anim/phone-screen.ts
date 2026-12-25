import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { prefersReducedMotion } from "./motion";

gsap.registerPlugin(ScrollTrigger);

/** Демка экрана телефона (кнопка «Передать показания»): стейт-машина
    idle → sending → accepted → idle, состояния — атрибутом data-ps-state
    на data-phone-scene; анимация состояний — вся в CSS (home.css),
    здесь только клики, тексты, счётчики и таймеры (как copy.ts).

    Клик: «Передаём…» + прогресс-полоска (SUBMIT_DUR — синхронно с
    keyframes ps-cta-strip в home.css), затем «Принято ✓»: значения
    карточек тикают вверх (count-up), дельты пересчитываются от базы
    «прошлого месяца» и вспыхивают (CSS), после HOLD_DUR откат в idle.
    Повторные клики не в idle игнорируются — кнопка всегда проживает
    полный цикл. Прирост каждой отправки — ELEC_STEP / WATER_STEP; при
    полном уходе сцены из кадра (линия как у phone-scene: stView)
    стейт, значения и дельты возвращаются к стартовым — демка всегда
    начинается с «свежего» телефона.

    Сцена под aria-hidden (осознанное): клики — зрячая демонстрация,
    клавиатурой не водятся. reduced-motion: модуль не инициализируется —
    стейты не ставятся, CSS-состояния не включаются, экран статичен.

    Отбор только по data-* ([data-ps-submit], [data-ps-value-*],
    [data-ps-delta-*]); стартовые тексты берутся из разметки один раз
    (источник — HTML) и ею же восстанавливаются, дублей констант нет. */

const SUBMIT_DUR = 1.1; // прогресс по кнопке, с (синхронно с ps-cta-strip)
const HOLD_DUR = 2.6; // кнопка держит «Принято ✓», с
const COUNTUP_DUR = 0.6; // тик чисел карточек, с
const ELEC_BASE = 4650; // «прошлый месяц», кВт·ч (задает стартовую дельту −3%)
const WATER_BASE = 127; // «прошлый месяц», м³ (задает стартовую дельту +1%)
const ELEC_STEP: [number, number] = [40, 70]; // прирост отправки, кВт·ч
const WATER_STEP: [number, number] = [1, 2]; // м³

const SUBMIT_TEXT = "Передаём…";
const ACCEPTED_TEXT = "Принято ✓";

const fmt = (n: number): string => n.toLocaleString("ru-RU");

const randIn = ([a, b]: [number, number]): number => a + Math.floor(Math.random() * (b - a + 1));

const numFrom = (text: string): number => Number(text.replace(/\D/g, "")) || 0;

const deltaText = (cur: number, base: number): string => {
  const d = Math.round((cur / base - 1) * 100);
  if (d === 0) return "0% к прошлому месяцу";
  const sign = d < 0 ? "−" : "+";
  return `${sign}${Math.abs(d)}% к прошлому месяцу`;
};

export type PhoneScreenOptions = {
  containerAnimation?: (() => gsap.core.Animation | null) | gsap.core.Animation | null;
};

export function initPhoneScreen(
  scene: HTMLElement,
  { containerAnimation }: PhoneScreenOptions = {},
): () => void {
  const submit = scene.querySelector<HTMLElement>("[data-ps-submit]");
  const elecEl = scene.querySelector<HTMLElement>("[data-ps-value-electric]");
  const waterEl = scene.querySelector<HTMLElement>("[data-ps-value-water]");
  const elecDelta = scene.querySelector<HTMLElement>("[data-ps-delta-electric]");
  const waterDelta = scene.querySelector<HTMLElement>("[data-ps-delta-water]");
  if (!submit || !elecEl || !waterEl || !elecDelta || !waterDelta) return () => {};

  if (prefersReducedMotion()) return () => {};

  // стейт живёт на узле сцены (data-ps-state читает CSS от data-phone-scene)
  const sceneEl = scene.querySelector<HTMLElement>("[data-phone-scene]") ?? scene;

  // стартовый кадр — из разметки: рестор вернёт его же (источник — HTML)
  const initial = {
    submitText: submit.textContent ?? "",
    elec: elecEl.textContent ?? "",
    water: waterEl.textContent ?? "",
    elecDelta: elecDelta.textContent ?? "",
    waterDelta: waterDelta.textContent ?? "",
  };

  let elec = numFrom(initial.elec);
  let water = numFrom(initial.water);

  const timers = new Set<ReturnType<typeof setTimeout>>();
  let tweens: gsap.core.Tween[] = [];

  const later = (fn: () => void, ms: number): void => {
    const id = setTimeout(() => {
      timers.delete(id);
      fn();
    }, ms);
  };

  const setState = (s: "idle" | "sending" | "accepted"): void => {
    sceneEl.dataset.psState = s;
  };

  const busy = (): boolean => {
    const s = sceneEl.dataset.psState;
    return s !== undefined && s !== "idle";
  };

  const countTo = (el: HTMLElement, from: number, to: number): void => {
    const obj = { v: from };
    tweens.push(
      gsap.to(obj, {
        v: to,
        duration: COUNTUP_DUR,
        ease: "power2.out",
        onUpdate: () => {
          el.textContent = fmt(Math.round(obj.v));
        },
      }),
    );
  };

  const applyValues = (): void => {
    const prevElec = elec;
    const prevWater = water;
    elec += randIn(ELEC_STEP);
    water += randIn(WATER_STEP);
    countTo(elecEl, prevElec, elec);
    countTo(waterEl, prevWater, water);
    // дельты — сразу к финальным значениям: вспышка (CSS) покрывает прыжок
    elecDelta.textContent = deltaText(elec, ELEC_BASE);
    waterDelta.textContent = deltaText(water, WATER_BASE);
  };

  const reset = (): void => {
    for (const tw of tweens) tw.kill();
    tweens = [];
    for (const id of timers) clearTimeout(id);
    timers.clear();
    submit.textContent = initial.submitText;
    elecEl.textContent = initial.elec;
    waterEl.textContent = initial.water;
    elecDelta.textContent = initial.elecDelta;
    waterDelta.textContent = initial.waterDelta;
    elec = numFrom(initial.elec);
    water = numFrom(initial.water);
    setState("idle");
  };

  const onSubmit = (): void => {
    if (busy()) return;
    setState("sending");
    submit.textContent = SUBMIT_TEXT;
    later(() => {
      setState("accepted");
      submit.textContent = ACCEPTED_TEXT;
      applyValues();
      later(() => {
        setState("idle");
        submit.textContent = initial.submitText;
      }, HOLD_DUR * 1000);
    }, SUBMIT_DUR * 1000);
  };

  submit.addEventListener("click", onSubmit);

  // Стейт-машина жива всегда — сброс чисел привязан к окну видимости
  // сцены на тех же линиях, что у phone-scene: полное ухождение (в любую
  // сторону) возвращает стартовый кадр. Ветки по ширине — как там.
  const mm = gsap.matchMedia();
  mm.add("(min-width: 768px)", () => {
    const raw = containerAnimation;
    const ca = typeof raw === "function" ? raw() : raw;
    const stView = ScrollTrigger.create({
      trigger: sceneEl,
      containerAnimation: ca ?? undefined,
      start: ca ? "left 100%" : "top bottom",
      end: ca ? "right 0%" : "bottom top",
      onLeave: reset,
      onLeaveBack: reset,
    });
    return () => stView.kill();
  });
  mm.add("(max-width: 767px)", () => {
    const stView = ScrollTrigger.create({
      trigger: sceneEl,
      start: "top bottom",
      end: "bottom top",
      onLeave: reset,
      onLeaveBack: reset,
    });
    return () => stView.kill();
  });

  return () => {
    submit.removeEventListener("click", onSubmit);
    mm.revert();
    reset();
  };
}

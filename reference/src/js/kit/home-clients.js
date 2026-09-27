import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { prefersReducedMotion } from "./motion.js";
import { revealLines } from "./lines.js";
import { resolveCA } from "./story-util.js";

gsap.registerPlugin(ScrollTrigger);

const isDesktop = () => window.matchMedia("(min-width: 768px)").matches;

/** Clients: reveal списка (desktop containerAnimation "left 75%" / mobile "top 85%"),
    после reveal список получает data-clients-list-interactive (ховер-приглушение
    рядов и CSS-логотипы). Мобайл: активный ряд по скроллу + смена логотипа.
    См. notes/animations.md §10 и чанк Clients.astro. */
export function initHomeClients(section, { containerAnimation } = {}) {
  const list = section.querySelector("[data-clients-list]");
  const rows = [...section.querySelectorAll("[data-client-row]")];
  const plainRows = rows.filter((r) => !r.hasAttribute("data-client-more"));
  const mobileLogos = [...section.querySelectorAll("[data-client-mobile-logo]")];
  const textWraps = [...section.querySelectorAll("[data-client-text-wrap]")];
  const more = section.querySelector("[data-client-more]");
  if (!list) return () => {};

  const ca = resolveCA(containerAnimation);
  const splits = [];
  const tweens = [];

  // ховер-приглушение (только после reveal — как в оригинале)
  const dimTo = (index) => {
    if (!isDesktop()) return;
    textWraps.forEach((w, i) => {
      if (w === more) return;
      w.style.setProperty("opacity", i === index ? "1" : "0.25");
    });
  };
  const restore = () => {
    if (!isDesktop()) return;
    textWraps.forEach((w) => w !== more && w.style.removeProperty("opacity"));
  };
  const hoverOffs = [];
  rows.forEach((row, i) => {
    const enter = () => list.hasAttribute("data-clients-list-interactive") && dimTo(i);
    const leave = (e) => {
      if (!list.hasAttribute("data-clients-list-interactive")) return;
      const to = e.relatedTarget;
      (to instanceof Node && list.contains(to)) || restore();
    };
    row.addEventListener("pointerenter", enter);
    row.addEventListener("pointerleave", leave);
    row.addEventListener("focusin", enter);
    row.addEventListener("focusout", leave);
    hoverOffs.push(() => {
      row.removeEventListener("pointerenter", enter);
      row.removeEventListener("pointerleave", leave);
      row.removeEventListener("focusin", enter);
      row.removeEventListener("focusout", leave);
    });
  });
  const leaveList = (e) => {
    if (!list.hasAttribute("data-clients-list-interactive")) return;
    const to = e.relatedTarget;
    (to instanceof Node && list.contains(to)) || restore();
  };
  list.addEventListener("pointerleave", leaveList);
  hoverOffs.push(() => list.removeEventListener("pointerleave", leaveList));

  // reveal
  const mm = gsap.matchMedia();
  const armReveal = (stOpts) => {
    ScrollTrigger.create({
      ...stOpts,
      trigger: list,
      once: true,
      onEnter: () => {
        const tl = revealLines([list], { staggerEach: 0.15, splitCollector: splits });
        const moreLine = more?.querySelector("[data-line]");
        if (more && moreLine) {
          const at = textWraps.filter((w) => w !== more).length * 0.15;
          tl.set(more, { opacity: 0.5 }, at);
          tl.fromTo(moreLine, { yPercent: 102, force3D: true }, { yPercent: 0, duration: 1.7, ease: "power3.out", force3D: true }, at);
        }
        tl.eventCallback("onComplete", () => list.setAttribute("data-clients-list-interactive", ""));
        tweens.push(tl);
      },
    });
  };
  mm.add("(min-width: 768px)", () => {
    armReveal({ containerAnimation: ca, start: "left 75%" });
    return () => {};
  });
  mm.add("(max-width: 767px)", () => {
    if (prefersReducedMotion()) {
      list.setAttribute("data-clients-list-interactive", "");
      gsap.set([list, more].filter(Boolean), { opacity: 1, clearProps: "opacity" });
      return () => {};
    }
    armReveal({ start: "top 85%" });

    // активный ряд по скроллу + смена мобильного логотипа
    if (plainRows.length === 0 || plainRows.length !== mobileLogos.length) return () => {};
    const reduced = prefersReducedMotion();
    let active = -1;
    const grid = section.querySelector("[data-clients-mobile-grid]");
    const syncRowHeight = () => {
      grid?.style.setProperty("--client-row-height", `${plainRows[0].getBoundingClientRect().height}px`);
    };
    syncRowHeight();
    document.fonts.ready.then(syncRowHeight);
    const setActive = (index, animate = true) => {
      if (index === active) return;
      const prevLogo = mobileLogos[active];
      const nextLogo = mobileLogos[index];
      active = index;
      gsap.to(plainRows, {
        opacity: (i) => (i === index ? 1 : 0.35),
        duration: reduced || !animate ? 0 : 0.45,
        ease: "power3.out",
        overwrite: "auto",
      });
      if (prevLogo) {
        gsap.killTweensOf(prevLogo);
        gsap.to(prevLogo, { scale: 0, yPercent: -20, opacity: 0, duration: reduced ? 0 : 0.8, ease: "power3.out" });
      }
      gsap.killTweensOf(nextLogo);
      gsap.fromTo(
        nextLogo,
        { scale: animate && !reduced ? 0 : 1, yPercent: 20, opacity: 0 },
        { scale: 1, yPercent: 0, opacity: 1, duration: animate && !reduced ? 0.8 : 0, ease: "power3.out" },
      );
    };
    setActive(0, false);
    const triggers = plainRows.map((row, i) =>
      ScrollTrigger.create({
        trigger: row,
        start: "top center",
        end: "bottom center",
        onEnter: () => setActive(i),
        onEnterBack: () => setActive(i),
      }),
    );
    window.addEventListener("resize", syncRowHeight);
    return () => {
      window.removeEventListener("resize", syncRowHeight);
      for (const t of triggers) t.kill();
      gsap.killTweensOf([...plainRows, ...mobileLogos]);
      gsap.set(plainRows, { clearProps: "opacity" });
      gsap.set(mobileLogos, { clearProps: "transform,opacity" });
    };
  });

  return () => {
    mm.revert();
    for (const fn of hoverOffs) fn();
    for (const t of tweens) t.kill();
    for (const s of splits) s.revert();
  };
}

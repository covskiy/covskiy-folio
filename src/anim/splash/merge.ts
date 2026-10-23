/**
 * Склейка морфинг-половинок в цельный <path> по завершении морфа
 *
 * Пары половинок (карета m — две буквы, каждая из половинок a и b) на
 * финальном кадре дают смежные контуры с точным общим ребром. Геометрия
 * совпадает, но это ДВА элемента, и браузерный антиалиасинг на смежных
 * рёстрах разных покрытий даёт волосяной шов (на мобильных DPR 3 он
 * виден). Цельный <path> с двумя подконтурами растеризуется одним
 * покрытием — внутреннее общее ребро искры не даёт.
 *
 * Данные не трогаются: d цельного пути — конкатенация final обеих
 * половин (paths.ts): каждая половина — подконтур с M-разделителем,
 * половинки взаимно замыкаются по общему ребру.
 *
 * Склейка только финального состояния: до t=1 половинки рендерятся
 * по-элементно (~/motion-tracks.ts задаёт им кусочно-линейные кадры), и
 * цельный путь в движении не существует. Цельный путь держится от
 * финала морфа до конца жизни оверлея: resetMerged — defensive перед
 * перезапуском сцены (~/motion.ts, playScene).
 */
import { devWarn } from "./warn";
import type { MorphJob } from "./motion";

/** Связки половинок, дающие шов на финале. */
const MERGE_GROUPS: [string, string][] = [
  ["letter_m1a", "letter_m1b"],
  ["letter_m_2a", "letter_m_2b"],
];

const SVG_NS = "http://www.w3.org/2000/svg";

/** Запись одной склейки — для симметричного возврата в resetMerged. */
interface MergeRecord {
  merged: SVGPathElement;
  halves: SVGPathElement[];
}

let records: MergeRecord[] = [];

/** Найти job по id пары. */
const byId = (jobs: MorphJob[], id: string): MorphJob | undefined =>
  jobs.find((job) => job.id === id);

/**
 * Заменить пары половинок цельными путями: по группе создаётся
 * <path d = final_a + " " + final_b>, половинки прячутся. Всё в один
 * фрейм — без вспышки шва. Неполная группа (половина не заведена) —
 * devWarn и пропуск: шов остаётся, как в эталоне.
 */
export function swapMerged(jobs: MorphJob[]): void {
  resetMerged();
  for (const [idA, idB] of MERGE_GROUPS) {
    const a = byId(jobs, idA);
    const b = byId(jobs, idB);
    if (!a || !b) {
      devWarn(`[splash] склейка ${idA}+${idB} пропущена: половина не найдена`);
      continue;
    }

    const merged = document.createElementNS(SVG_NS, "path");
    merged.setAttribute("d", `${a.final} ${b.final}`);
    merged.setAttribute("data-morph-merged", `${idA}+${idB}`);
    merged.style.fill = a.path.style.fill;

    // Рядом с половинами, в тот же слой; порядок неважен — половинки
    // смежны и не пересекаются.
    a.path.parentNode?.insertBefore(merged, a.path.nextSibling);
    a.path.style.display = "none";
    b.path.style.display = "none";

    records.push({ merged, halves: [a.path, b.path] });
  }
}

/** Убрать цельные пути, вернуть половинам видимость (DOM-воск по атрибуту). */
export function resetMerged(): void {
  for (const record of records) {
    record.merged.remove();
    for (const half of record.halves) half.style.display = "";
  }
  records = [];
  // Подстраховка: воск по атрибуту — устойчив к пересозданию jobs.
  const leftovers = document.querySelectorAll("[data-morph-merged]");
  for (const leftover of leftovers) leftover.remove();
}

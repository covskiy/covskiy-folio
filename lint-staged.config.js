// Скиллы устанавливаются skills CLI; их содержимое зафиксировано хешами в
// skills-lock.json. Автоформатирование и линт не должны их трогать, поэтому
// файлы из .agents/** отфильтровываются до вызова инструментов.
const isSkillFile = (file) => /(?:^|[\\/])\.agents[\\/]/.test(file);
const select = (files) => files.filter((file) => !isSkillFile(file));

export default {
  "*.{ts,tsx,js,jsx,mjs,cjs,mts,cts}": (files) => {
    const targets = select(files);
    if (targets.length === 0) return [];
    return [`oxfmt ${targets.join(" ")}`, `oxlint --fix ${targets.join(" ")}`];
  },
  "*.{json,jsonc,css,html,md}": (files) => {
    const targets = select(files);
    if (targets.length === 0) return [];
    return `oxfmt ${targets.join(" ")}`;
  },
};

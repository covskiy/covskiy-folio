// Чистка SVG-глифа перед переносом геометрии в src/chat/chat-invite-icon.ts.
// Отличие от пресета по умолчанию: путь не «оптимизируется» структурно —
// иначе у chat.svg схлопываются повторяющиеся сегменты (25/7/7 → 14/7/7)
// и морф перестаёт идти точка в точку. Точность 3 знака — 0.001 холста.
export default {
  plugins: [
    {
      name: "preset-default",
      params: {
        overrides: {
          convertPathData: {
            removeUseless: false,
            collapseRepeated: false,
            utilizeAbsolute: false,
            forceAbsolute: false,
            precision: 3,
          },
        },
      },
    },
    { name: "removeAttrs", params: { attrs: ["class", "style", "version", "id"] } },
  ],
};

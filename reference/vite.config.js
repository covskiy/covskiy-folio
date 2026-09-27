import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { readdirSync } from "node:fs";

const root = dirname(fileURLToPath(import.meta.url));
const page = (p) => resolve(root, p);

// входы works/* из файловой системы — новые кейсы от gen-works-html.mjs
// попадают в сборку автоматически (иначе vite молча не кладёт их в dist)
const workInputs = Object.fromEntries(
  readdirSync(resolve(root, "works"))
    .filter((f) => f.endsWith(".html"))
    .map((f) => [`work_${f.replace(/\.html$/, "").replace(/-/g, "_")}`, page(`works/${f}`)]),
);

export default {
  build: {
    rollupOptions: {
      input: {
        home: page("index.html"),
        about: page("about.html"),
        works: page("works.html"),
        ...workInputs,
      },
    },
  },
};

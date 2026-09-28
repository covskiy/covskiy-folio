import { i as e } from "./initPageTransitions.Ca9oQZ18.js";
const n = e();
window.addEventListener(
  "pagehide",
  (i) => {
    i.persisted || n();
  },
  { once: !0 },
);

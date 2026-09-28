import { S as r } from "./setup.ehf6vWB0.js";
let e = 0;
function n() {
  e ||
    (e = window.requestAnimationFrame(() => {
      ((e = 0), r.refresh());
    }));
}
export { n as s };

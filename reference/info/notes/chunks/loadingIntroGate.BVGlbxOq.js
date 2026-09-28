let e = !1;
const n = [];
let o = !1;
const i = [];
let a = !1;
const r = [];
function s(t) {
  if (e) {
    queueMicrotask(t);
    return;
  }
  n.push(t);
}
function f() {
  if (!e) {
    e = !0;
    for (const t of n) t();
    n.length = 0;
  }
}
function l() {
  if (!o) {
    o = !0;
    for (const t of i) t();
    i.length = 0;
  }
}
function u(t) {
  if (a) {
    queueMicrotask(t);
    return;
  }
  r.push(t);
}
function g() {
  if (!a) {
    a = !0;
    for (const t of r) t();
    r.length = 0;
  }
}
export { u as a, l as b, g as c, f as m, s as w };

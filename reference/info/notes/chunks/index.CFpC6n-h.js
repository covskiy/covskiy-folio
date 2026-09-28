(function () {
  function t() {
    for (var n = arguments.length, i = 0; i < n; i++) {
      var a = i < 0 || arguments.length <= i ? void 0 : arguments[i];
      a.nodeType === 1 || a.nodeType === 11
        ? this.appendChild(a)
        : this.appendChild(document.createTextNode(String(a)));
    }
  }
  function e() {
    for (; this.lastChild;) this.removeChild(this.lastChild);
    arguments.length && this.append.apply(this, arguments);
  }
  function r() {
    for (var n = this.parentNode, i = arguments.length, a = new Array(i), o = 0; o < i; o++) a[o] = arguments[o];
    var s = a.length;
    if (n)
      for (s || n.removeChild(this); s--;) {
        var c = a[s];
        (typeof c != "object"
          ? (c = this.ownerDocument.createTextNode(c))
          : c.parentNode && c.parentNode.removeChild(c),
          s ? n.insertBefore(this.previousSibling, c) : n.replaceChild(c, this));
      }
  }
  typeof Element < "u" &&
    (Element.prototype.append || ((Element.prototype.append = t), (DocumentFragment.prototype.append = t)),
    Element.prototype.replaceChildren ||
      ((Element.prototype.replaceChildren = e), (DocumentFragment.prototype.replaceChildren = e)),
    Element.prototype.replaceWith ||
      ((Element.prototype.replaceWith = r), (DocumentFragment.prototype.replaceWith = r)));
})();
function yt(t, e) {
  if (!(t instanceof e)) throw new TypeError("Cannot call a class as a function");
}
function Y(t, e) {
  for (var r = 0; r < e.length; r++) {
    var n = e[r];
    ((n.enumerable = n.enumerable || !1),
      (n.configurable = !0),
      "value" in n && (n.writable = !0),
      Object.defineProperty(t, n.key, n));
  }
}
function X(t, e, r) {
  return (e && Y(t.prototype, e), r && Y(t, r), t);
}
function gt(t, e, r) {
  return (
    e in t ? Object.defineProperty(t, e, { value: r, enumerable: !0, configurable: !0, writable: !0 }) : (t[e] = r),
    t
  );
}
function q(t, e) {
  var r = Object.keys(t);
  if (Object.getOwnPropertySymbols) {
    var n = Object.getOwnPropertySymbols(t);
    (e &&
      (n = n.filter(function (i) {
        return Object.getOwnPropertyDescriptor(t, i).enumerable;
      })),
      r.push.apply(r, n));
  }
  return r;
}
function G(t) {
  for (var e = 1; e < arguments.length; e++) {
    var r = arguments[e] != null ? arguments[e] : {};
    e % 2
      ? q(Object(r), !0).forEach(function (n) {
          gt(t, n, r[n]);
        })
      : Object.getOwnPropertyDescriptors
        ? Object.defineProperties(t, Object.getOwnPropertyDescriptors(r))
        : q(Object(r)).forEach(function (n) {
            Object.defineProperty(t, n, Object.getOwnPropertyDescriptor(r, n));
          });
  }
  return t;
}
function K(t, e) {
  return bt(t) || St(t, e) || Z(t, e) || Et();
}
function p(t) {
  return mt(t) || wt(t) || Z(t) || Ct();
}
function mt(t) {
  if (Array.isArray(t)) return I(t);
}
function bt(t) {
  if (Array.isArray(t)) return t;
}
function wt(t) {
  if (typeof Symbol < "u" && Symbol.iterator in Object(t)) return Array.from(t);
}
function St(t, e) {
  if (!(typeof Symbol > "u" || !(Symbol.iterator in Object(t)))) {
    var r = [],
      n = !0,
      i = !1,
      a = void 0;
    try {
      for (
        var o = t[Symbol.iterator](), s;
        !(n = (s = o.next()).done) && (r.push(s.value), !(e && r.length === e));
        n = !0
      );
    } catch (c) {
      ((i = !0), (a = c));
    } finally {
      try {
        !n && o.return != null && o.return();
      } finally {
        if (i) throw a;
      }
    }
    return r;
  }
}
function Z(t, e) {
  if (t) {
    if (typeof t == "string") return I(t, e);
    var r = Object.prototype.toString.call(t).slice(8, -1);
    if ((r === "Object" && t.constructor && (r = t.constructor.name), r === "Map" || r === "Set")) return Array.from(t);
    if (r === "Arguments" || /^(?:Ui|I)nt(?:8|16|32)(?:Clamped)?Array$/.test(r)) return I(t, e);
  }
}
function I(t, e) {
  (e == null || e > t.length) && (e = t.length);
  for (var r = 0, n = new Array(e); r < e; r++) n[r] = t[r];
  return n;
}
function Ct() {
  throw new TypeError(`Invalid attempt to spread non-iterable instance.
In order to be iterable, non-array objects must have a [Symbol.iterator]() method.`);
}
function Et() {
  throw new TypeError(`Invalid attempt to destructure non-iterable instance.
In order to be iterable, non-array objects must have a [Symbol.iterator]() method.`);
}
function A(t, e) {
  return Object.getOwnPropertyNames(Object(t)).reduce(function (r, n) {
    var i = Object.getOwnPropertyDescriptor(Object(t), n),
      a = Object.getOwnPropertyDescriptor(Object(e), n);
    return Object.defineProperty(r, n, a || i);
  }, {});
}
function _(t) {
  return typeof t == "string";
}
function B(t) {
  return Array.isArray(t);
}
function L() {
  var t = arguments.length > 0 && arguments[0] !== void 0 ? arguments[0] : {},
    e = A(t),
    r;
  return (
    e.types !== void 0 ? (r = e.types) : e.split !== void 0 && (r = e.split),
    r !== void 0 &&
      (e.types = (_(r) || B(r) ? String(r) : "")
        .split(",")
        .map(function (n) {
          return String(n).trim();
        })
        .filter(function (n) {
          return /((line)|(word)|(char))/i.test(n);
        })),
    (e.absolute || e.position) && (e.absolute = e.absolute || /absolute/.test(t.position)),
    e
  );
}
function V(t) {
  var e = _(t) || B(t) ? String(t) : "";
  return { none: !e, lines: /line/i.test(e), words: /word/i.test(e), chars: /char/i.test(e) };
}
function $(t) {
  return t !== null && typeof t == "object";
}
function Ot(t) {
  return $(t) && /^(1|3|11)$/.test(t.nodeType);
}
function At(t) {
  return typeof t == "number" && t > -1 && t % 1 === 0;
}
function jt(t) {
  return $(t) && At(t.length);
}
function T(t) {
  return B(t) ? t : t == null ? [] : jt(t) ? Array.prototype.slice.call(t) : [t];
}
function J(t) {
  var e = t;
  return (
    _(t) &&
      (/^(#[a-z]\w+)$/.test(t.trim())
        ? (e = document.getElementById(t.trim().slice(1)))
        : (e = document.querySelectorAll(t))),
    T(e).reduce(function (r, n) {
      return [].concat(p(r), p(T(n).filter(Ot)));
    }, [])
  );
}
var Tt = Object.entries,
  R = "_splittype",
  g = {},
  xt = 0;
function w(t, e, r) {
  if (!$(t)) return (console.warn("[data.set] owner is not an object"), null);
  var n = t[R] || (t[R] = ++xt),
    i = g[n] || (g[n] = {});
  return (
    r === void 0
      ? e && Object.getPrototypeOf(e) === Object.prototype && (g[n] = G(G({}, i), e))
      : e !== void 0 && (i[e] = r),
    r
  );
}
function j(t, e) {
  var r = $(t) ? t[R] : null,
    n = (r && g[r]) || {};
  return n;
}
function Q(t) {
  var e = t && t[R];
  e && (delete t[e], delete g[e]);
}
function Wt() {
  Object.keys(g).forEach(function (t) {
    delete g[t];
  });
}
function _t() {
  Tt(g).forEach(function (t) {
    var e = K(t, 2),
      r = e[0],
      n = e[1],
      i = n.isRoot,
      a = n.isSplit;
    (!i || !a) && ((g[r] = null), delete g[r]);
  });
}
function Pt(t) {
  var e = arguments.length > 1 && arguments[1] !== void 0 ? arguments[1] : " ",
    r = t ? String(t) : "";
  return r.trim().replace(/\s+/g, " ").split(e);
}
var U = "\\ud800-\\udfff",
  tt = "\\u0300-\\u036f\\ufe20-\\ufe23",
  et = "\\u20d0-\\u20f0",
  rt = "\\ufe0e\\ufe0f",
  Nt = "[".concat(U, "]"),
  F = "[".concat(tt).concat(et, "]"),
  H = "\\ud83c[\\udffb-\\udfff]",
  Dt = "(?:".concat(F, "|").concat(H, ")"),
  nt = "[^".concat(U, "]"),
  it = "(?:\\ud83c[\\udde6-\\uddff]){2}",
  at = "[\\ud800-\\udbff][\\udc00-\\udfff]",
  ot = "\\u200d",
  st = "".concat(Dt, "?"),
  ct = "[".concat(rt, "]?"),
  Lt = "(?:" + ot + "(?:" + [nt, it, at].join("|") + ")" + ct + st + ")*",
  Rt = ct + st + Lt,
  $t = "(?:".concat(
    ["".concat(nt).concat(F, "?"), F, it, at, Nt].join("|"),
    `
)`,
  ),
  kt = RegExp("".concat(H, "(?=").concat(H, ")|").concat($t).concat(Rt), "g"),
  It = [ot, U, tt, et, rt],
  Ft = RegExp("[".concat(It.join(""), "]"));
function Ht(t) {
  return t.split("");
}
function lt(t) {
  return Ft.test(t);
}
function Mt(t) {
  return t.match(kt) || [];
}
function Bt(t) {
  return lt(t) ? Mt(t) : Ht(t);
}
function Vt(t) {
  return t == null ? "" : String(t);
}
function Ut(t) {
  var e = arguments.length > 1 && arguments[1] !== void 0 ? arguments[1] : "";
  return ((t = Vt(t)), t && _(t) && !e && lt(t) ? Bt(t) : t.split(e));
}
function M(t, e) {
  var r = document.createElement(t);
  return (
    e &&
      Object.keys(e).forEach(function (n) {
        var i = e[n],
          a = _(i) ? i.trim() : i;
        a === null || a === "" || (n === "children" ? r.append.apply(r, p(T(a))) : r.setAttribute(n, a));
      }),
    r
  );
}
var z = {
  splitClass: "",
  lineClass: "line",
  wordClass: "word",
  charClass: "char",
  types: ["lines", "words", "chars"],
  absolute: !1,
  tagName: "div",
};
function zt(t, e) {
  e = A(z, e);
  var r = V(e.types),
    n = e.tagName,
    i = t.nodeValue,
    a = document.createDocumentFragment(),
    o = [],
    s = [];
  return (
    /^\s/.test(i) && a.append(" "),
    (o = Pt(i).reduce(function (c, v, m, h) {
      var y, d;
      return (
        r.chars &&
          (d = Ut(v).map(function (b) {
            var S = M(n, {
              class: "".concat(e.splitClass, " ").concat(e.charClass),
              style: "display: inline-block;",
              children: b,
            });
            return (w(S, "isChar", !0), (s = [].concat(p(s), [S])), S);
          })),
        r.words || r.lines
          ? ((y = M(n, {
              class: "".concat(e.wordClass, " ").concat(e.splitClass),
              style: "display: inline-block; ".concat(r.words && e.absolute ? "position: relative;" : ""),
              children: r.chars ? d : v,
            })),
            w(y, { isWord: !0, isWordStart: !0, isWordEnd: !0 }),
            a.appendChild(y))
          : d.forEach(function (b) {
              a.appendChild(b);
            }),
        m < h.length - 1 && a.append(" "),
        r.words ? c.concat(y) : c
      );
    }, [])),
    /\s$/.test(i) && a.append(" "),
    t.replaceWith(a),
    { words: o, chars: s }
  );
}
function ut(t, e) {
  var r = t.nodeType,
    n = { words: [], chars: [] };
  if (!/(1|3|11)/.test(r)) return n;
  if (r === 3 && /\S/.test(t.nodeValue)) return zt(t, e);
  var i = T(t.childNodes);
  if (i.length && (w(t, "isSplit", !0), !j(t).isRoot)) {
    ((t.style.display = "inline-block"), (t.style.position = "relative"));
    var a = t.nextSibling,
      o = t.previousSibling,
      s = t.textContent || "",
      c = a ? a.textContent : " ",
      v = o ? o.textContent : " ";
    w(t, { isWordEnd: /\s$/.test(s) || /^\s/.test(c), isWordStart: /^\s/.test(s) || /\s$/.test(v) });
  }
  return i.reduce(function (m, h) {
    var y = ut(h, e),
      d = y.words,
      b = y.chars;
    return { words: [].concat(p(m.words), p(d)), chars: [].concat(p(m.chars), p(b)) };
  }, n);
}
function Yt(t, e, r, n) {
  if (!r.absolute) return { top: e ? t.offsetTop : null };
  var i = t.offsetParent,
    a = K(n, 2),
    o = a[0],
    s = a[1],
    c = 0,
    v = 0;
  if (i && i !== document.body) {
    var m = i.getBoundingClientRect();
    ((c = m.x + o), (v = m.y + s));
  }
  var h = t.getBoundingClientRect(),
    y = h.width,
    d = h.height,
    b = h.x,
    S = h.y,
    P = S + s - v,
    k = b + o - c;
  return { width: y, height: d, top: P, left: k };
}
function ft(t) {
  j(t).isWord
    ? (Q(t), t.replaceWith.apply(t, p(t.childNodes)))
    : T(t.children).forEach(function (e) {
        return ft(e);
      });
}
var Xt = function () {
  return document.createDocumentFragment();
};
function qt(t, e, r) {
  var n = V(e.types),
    i = e.tagName,
    a = t.getElementsByTagName("*"),
    o = [],
    s = [],
    c = null,
    v,
    m,
    h,
    y = [],
    d = t.parentElement,
    b = t.nextElementSibling,
    S = Xt(),
    P = window.getComputedStyle(t),
    k = P.textAlign,
    pt = parseFloat(P.fontSize),
    ht = pt * 0.2;
  return (
    e.absolute &&
      ((h = { left: t.offsetLeft, top: t.offsetTop, width: t.offsetWidth }),
      (m = t.offsetWidth),
      (v = t.offsetHeight),
      w(t, { cssWidth: t.style.width, cssHeight: t.style.height })),
    T(a).forEach(function (l) {
      var u = l.parentElement === t,
        f = Yt(l, u, e, r),
        C = f.width,
        W = f.height,
        E = f.top,
        O = f.left;
      /^br$/i.test(l.nodeName) ||
        (n.lines && u && ((c === null || E - c >= ht) && ((c = E), o.push((s = []))), s.push(l)),
        e.absolute && w(l, { top: E, left: O, width: C, height: W }));
    }),
    d && d.removeChild(t),
    n.lines &&
      ((y = o.map(function (l) {
        var u = M(i, {
          class: "".concat(e.splitClass, " ").concat(e.lineClass),
          style: "display: block; text-align: ".concat(k, "; width: 100%;"),
        });
        w(u, "isLine", !0);
        var f = { height: 0, top: 1e4 };
        return (
          S.appendChild(u),
          l.forEach(function (C, W, E) {
            var O = j(C),
              N = O.isWordEnd,
              D = O.top,
              dt = O.height,
              vt = E[W + 1];
            ((f.height = Math.max(f.height, dt)),
              (f.top = Math.min(f.top, D)),
              u.appendChild(C),
              N && j(vt).isWordStart && u.append(" "));
          }),
          e.absolute && w(u, { height: f.height, top: f.top }),
          u
        );
      })),
      n.words || ft(S),
      t.replaceChildren(S)),
    e.absolute &&
      ((t.style.width = "".concat(t.style.width || m, "px")),
      (t.style.height = "".concat(v, "px")),
      T(a).forEach(function (l) {
        var u = j(l),
          f = u.isLine,
          C = u.top,
          W = u.left,
          E = u.width,
          O = u.height,
          N = j(l.parentElement),
          D = !f && N.isLine;
        ((l.style.top = "".concat(D ? C - N.top : C, "px")),
          (l.style.left = f ? "".concat(h.left, "px") : "".concat(W - (D ? h.left : 0), "px")),
          (l.style.height = "".concat(O, "px")),
          (l.style.width = f ? "".concat(h.width, "px") : "".concat(E, "px")),
          (l.style.position = "absolute"));
      })),
    d && (b ? d.insertBefore(t, b) : d.appendChild(t)),
    y
  );
}
var x = A(z, {}),
  Gt = (function () {
    X(t, null, [
      {
        key: "clearData",
        value: function () {
          Wt();
        },
      },
      {
        key: "setDefaults",
        value: function (r) {
          return ((x = A(x, L(r))), z);
        },
      },
      {
        key: "revert",
        value: function (r) {
          J(r).forEach(function (n) {
            var i = j(n),
              a = i.isSplit,
              o = i.html,
              s = i.cssWidth,
              c = i.cssHeight;
            a && ((n.innerHTML = o), (n.style.width = s || ""), (n.style.height = c || ""), Q(n));
          });
        },
      },
      {
        key: "create",
        value: function (r, n) {
          return new t(r, n);
        },
      },
      {
        key: "data",
        get: function () {
          return g;
        },
      },
      {
        key: "defaults",
        get: function () {
          return x;
        },
        set: function (r) {
          x = A(x, L(r));
        },
      },
    ]);
    function t(e, r) {
      (yt(this, t), (this.isSplit = !1), (this.settings = A(x, L(r))), (this.elements = J(e)), this.split());
    }
    return (
      X(t, [
        {
          key: "split",
          value: function (r) {
            var n = this;
            (this.revert(),
              this.elements.forEach(function (o) {
                w(o, "html", o.innerHTML);
              }),
              (this.lines = []),
              (this.words = []),
              (this.chars = []));
            var i = [window.pageXOffset, window.pageYOffset];
            r !== void 0 && (this.settings = A(this.settings, L(r)));
            var a = V(this.settings.types);
            a.none ||
              (this.elements.forEach(function (o) {
                w(o, "isRoot", !0);
                var s = ut(o, n.settings),
                  c = s.words,
                  v = s.chars;
                ((n.words = [].concat(p(n.words), p(c))), (n.chars = [].concat(p(n.chars), p(v))));
              }),
              this.elements.forEach(function (o) {
                if (a.lines || n.settings.absolute) {
                  var s = qt(o, n.settings, i);
                  n.lines = [].concat(p(n.lines), p(s));
                }
              }),
              (this.isSplit = !0),
              window.scrollTo(i[0], i[1]),
              _t());
          },
        },
        {
          key: "revert",
          value: function () {
            (this.isSplit && ((this.lines = null), (this.words = null), (this.chars = null), (this.isSplit = !1)),
              t.revert(this.elements));
          },
        },
      ]),
      t
    );
  })();
export { Gt as S };

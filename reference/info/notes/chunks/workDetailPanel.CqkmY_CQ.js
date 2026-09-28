import { a as Q } from "./lenis.UMZrGmQz.js";
import { p as Z } from "./motion.C0Ky0Fmd.js";
import { g as D } from "./setup.ehf6vWB0.js";
function ee(e, r) {
  const o = Array.from(e.children).filter(
    (i) => i instanceof HTMLElement && !i.hasAttribute("data-gallery-loop-repeat"),
  );
  if (o.length === 0) return null;
  const n = () => {
      const i = document.createDocumentFragment();
      for (const h of o) {
        const f = h.cloneNode(!0);
        (f.setAttribute("data-gallery-loop-repeat", "true"),
          f.setAttribute("aria-hidden", "true"),
          (f.style.pointerEvents = "none"));
        for (const y of f.querySelectorAll("a, button, input, [tabindex]")) y.setAttribute("tabindex", "-1");
        i.appendChild(f);
      }
      e.appendChild(i);
    },
    t = () => {
      const i = e.querySelectorAll("[data-gallery-loop-repeat]");
      return o.length > 0 ? Math.round(i.length / o.length) : 0;
    },
    c = () => {
      const i = e.querySelector("[data-gallery-loop-repeat]");
      return i && o[0] ? i.offsetTop - o[0].offsetTop : o.reduce((h, f) => h + f.offsetHeight, 0);
    },
    l = (i, h) => {
      if (i <= 0) return;
      const f = Math.max(1, Math.ceil((h * 2) / i)),
        y = t();
      for (let g = y; g < f; g++) n();
    };
  n();
  let u = c();
  return (
    l(u, r),
    {
      get loopSpan() {
        return u;
      },
      remeasure(i) {
        ((u = c()), l(u, i));
      },
      destroy() {
        for (const i of e.querySelectorAll("[data-gallery-loop-repeat]")) i.remove();
      },
    }
  );
}
const W = "app-scroll",
  te = (e, r, o) => e + (r - e) * o,
  re = (e, r) => {
    if (r <= 0) return 0;
    const o = e % r;
    return o < 0 ? o + r : o;
  };
function oe({ wrapper: e, content: r, lenis: o, virtualDrive: n }) {
  const t = ee(r, e.clientHeight);
  let c = 0,
    l = 0,
    u = 0,
    i = -9999,
    h = 0,
    f = 0;
  const y = 0.14,
    g = 0.28;
  n.addDelta = (m) => {
    l += m;
  };
  const w = (m) => {
      r.style.transform = `translate3d(0, ${-m}px, 0)`;
    },
    T = () => {
      (t?.remeasure(e.clientHeight),
        (c = t?.loopSpan ?? 0),
        !t && c <= 0 && (c = Math.max(0, r.scrollHeight - e.clientHeight)));
    },
    C = () => (t && c > 0 ? re(u, c) : Math.max(0, Math.min(u, c))),
    U = (m) => {
      Math.abs(m) < 0.001 || window.dispatchEvent(new CustomEvent(W, { detail: { delta: m } }));
    },
    _ = () => {
      u = te(u, l, y);
      const m = C(),
        S = m - h;
      ((h = m), Math.abs(m - i) > 0.01 && (w(m), (i = m)), (f += (S - f) * g), U(f));
    };
  let E = -1;
  const A = () => {
      E === -1 &&
        (E = requestAnimationFrame(() => {
          ((E = -1), T(), (i = -9999));
        }));
    },
    b = () => {
      (T(), (l = 0), (u = 0), (h = 0), (f = 0), w(0), (i = -9999), o.start());
    };
  b();
  const z = requestAnimationFrame(b);
  window.addEventListener("load", b, { once: !0 });
  const v = typeof ResizeObserver < "u" ? new ResizeObserver(A) : null;
  return (
    v?.observe(r),
    v?.observe(e),
    window.addEventListener("resize", A, { passive: !0 }),
    D.ticker.add(_),
    () => {
      (D.ticker.remove(_),
        window.removeEventListener("resize", A),
        v?.disconnect(),
        cancelAnimationFrame(z),
        E !== -1 && cancelAnimationFrame(E),
        r.style.removeProperty("transform"),
        t?.destroy(),
        (n.addDelta = () => {}));
    }
  );
}
const ne = 0.009,
  ae = 0.9,
  X = 0.11,
  ie = 0.38,
  Y = 32,
  le = `#version 300 es
precision mediump float;

uniform mat4 uProjection;
uniform mat4 uModel;
uniform float uScroll;
uniform vec2 uViewportSize;

in vec2 aPosition;
in vec2 aUv;

out vec2 vUv;

void main() {
  vUv = aUv;
  // Orthographic pixel overlay — keep z at 0 (large p.z values clip the whole quad).
  vec3 p = vec3(aPosition, 0.0);
  float globalX = uModel[3][0] + aPosition.x * uModel[0][0];
  float wave = sin((globalX / max(uViewportSize.x, 1.0)) * 3.141592653589793);
  float scroll = sign(uScroll) * pow(abs(uScroll), 1.15);
  float planeHeight = max(abs(uModel[1][1]), 1.0);
  float pixelDisplacement = wave * scroll * min(uViewportSize.x, uViewportSize.y) * ${ie.toFixed(2)};
  p.y += pixelDisplacement / planeHeight;
  gl_Position = uProjection * uModel * vec4(p, 1.0);
}
`,
  se = (e) => {
    const r = [];
    for (let o = 0; o <= e; o++) {
      const n = o / e;
      r.push(n, 0, n, 0, n, 1, n, 1);
    }
    return new Float32Array(r);
  },
  ce = (e, r, o) => Math.min(o, Math.max(r, e)),
  ue = `#version 300 es
precision mediump float;

uniform sampler2D uTexture;
uniform vec2 uPlaneSizes;
uniform vec2 uTextureSize;

in vec2 vUv;
out vec4 outColor;

void main() {
  vec2 ratio = vec2(
    min((uPlaneSizes.x / uPlaneSizes.y) / (uTextureSize.x / uTextureSize.y), 1.0),
    min((uPlaneSizes.y / uPlaneSizes.x) / (uTextureSize.y / uTextureSize.x), 1.0)
  );
  vec2 uv = vec2(
    vUv.x * ratio.x + (1.0 - ratio.x) * 0.5,
    vUv.y * ratio.y + (1.0 - ratio.y) * 0.5
  );
  outColor = texture(uTexture, uv);
}
`,
  $ = (e, r, o) => {
    const n = e.createShader(r);
    if (!n) throw new Error("[gallery-webgl] Failed to create shader");
    if ((e.shaderSource(n, o), e.compileShader(n), !e.getShaderParameter(n, e.COMPILE_STATUS))) {
      const t = e.getShaderInfoLog(n) ?? "unknown";
      throw (e.deleteShader(n), new Error(`[gallery-webgl] Shader compile: ${t}`));
    }
    return n;
  },
  de = (e) => {
    const r = e.createProgram();
    if (!r) throw new Error("[gallery-webgl] Failed to create program");
    const o = $(e, e.VERTEX_SHADER, le),
      n = $(e, e.FRAGMENT_SHADER, ue);
    if (
      (e.attachShader(r, o),
      e.attachShader(r, n),
      e.linkProgram(r),
      e.deleteShader(o),
      e.deleteShader(n),
      !e.getProgramParameter(r, e.LINK_STATUS))
    ) {
      const t = e.getProgramInfoLog(r) ?? "unknown";
      throw (e.deleteProgram(r), new Error(`[gallery-webgl] Program link: ${t}`));
    }
    return r;
  },
  fe = (e, r, o, n, t) => {
    const c = 1 / (r - o),
      l = 1 / (n - t),
      u = -0.5;
    return (
      (e[0] = -2 * c),
      (e[1] = 0),
      (e[2] = 0),
      (e[3] = 0),
      (e[4] = 0),
      (e[5] = -2 * l),
      (e[6] = 0),
      (e[7] = 0),
      (e[8] = 0),
      (e[9] = 0),
      (e[10] = u),
      (e[11] = 0),
      (e[12] = (r + o) * c),
      (e[13] = (t + n) * l),
      (e[14] = 0),
      (e[15] = 1),
      e
    );
  },
  me = (e, r, o, n, t) => (
    (e[0] = n),
    (e[1] = 0),
    (e[2] = 0),
    (e[3] = 0),
    (e[4] = 0),
    (e[5] = t),
    (e[6] = 0),
    (e[7] = 0),
    (e[8] = 0),
    (e[9] = 0),
    (e[10] = 1),
    (e[11] = 0),
    (e[12] = r),
    (e[13] = o),
    (e[14] = 0),
    (e[15] = 1),
    e
  ),
  j = (e) => {
    const r = e.style.transform;
    if (!r || r === "none") return 0;
    const o = r.match(/translate3d\([^,]+,\s*([-0-9.]+)px/i);
    if (o) return Number.parseFloat(o[1]) || 0;
    const n = r.match(/translateY\(\s*([-0-9.]+)px/i);
    return (n && Number.parseFloat(n[1])) || 0;
  },
  pe = (e) => e.currentSrc || e.src || e.getAttribute("src") || "";
function he({ canvas: e, wrapper: r, content: o, deferImageHide: n = !1 }) {
  const t = e.getContext("webgl2", { alpha: !0, antialias: !0 });
  if (!t) return (console.warn("[gallery-webgl] WebGL2 unavailable"), () => {});
  let c = !1;
  const l = de(t),
    u = new Float32Array(16),
    i = new Float32Array(16),
    h = se(Y),
    f = (Y + 1) * 2,
    y = t.createVertexArray(),
    g = t.createBuffer();
  (t.bindVertexArray(y), t.bindBuffer(t.ARRAY_BUFFER, g), t.bufferData(t.ARRAY_BUFFER, h, t.STATIC_DRAW));
  const w = t.getAttribLocation(l, "aPosition"),
    T = t.getAttribLocation(l, "aUv");
  (t.enableVertexAttribArray(w),
    t.vertexAttribPointer(w, 2, t.FLOAT, !1, 16, 0),
    t.enableVertexAttribArray(T),
    t.vertexAttribPointer(T, 2, t.FLOAT, !1, 16, 8));
  const C = t.getUniformLocation(l, "uProjection"),
    U = t.getUniformLocation(l, "uModel"),
    _ = t.getUniformLocation(l, "uScroll"),
    E = t.getUniformLocation(l, "uTexture"),
    A = t.getUniformLocation(l, "uPlaneSizes"),
    b = t.getUniformLocation(l, "uTextureSize"),
    z = t.getUniformLocation(l, "uViewportSize"),
    v = [],
    m = new Map();
  let S = 0,
    G = 1,
    F = 1,
    L = -1;
  const I = new WeakMap(),
    q = (s) => {
      (I.has(s) || I.set(s, { opacity: s.style.opacity, pointerEvents: s.style.pointerEvents }),
        (s.style.opacity = "0"),
        (s.style.pointerEvents = "none"));
    },
    O = () => {
      v.length = 0;
      for (const s of r.querySelectorAll("[data-gallery-webgl]")) {
        const a = s.querySelector("img[data-gallery-texture]");
        if (!a) continue;
        n || q(a);
        const d = pe(a);
        let p = m.get(d);
        p || ((p = { key: d, texture: null, loaded: !1, width: 1, height: 1 }), m.set(d, p));
        const R = { root: s, img: a, textureEntry: p, x: 0, y: 0, width: 0, height: 0 };
        v.push(R);
        const P = () => {
          if (c || p.loaded) return;
          const x = t.createTexture();
          x &&
            (t.bindTexture(t.TEXTURE_2D, x),
            t.texParameteri(t.TEXTURE_2D, t.TEXTURE_WRAP_S, t.CLAMP_TO_EDGE),
            t.texParameteri(t.TEXTURE_2D, t.TEXTURE_WRAP_T, t.CLAMP_TO_EDGE),
            t.texParameteri(t.TEXTURE_2D, t.TEXTURE_MIN_FILTER, t.LINEAR),
            t.texParameteri(t.TEXTURE_2D, t.TEXTURE_MAG_FILTER, t.LINEAR),
            t.pixelStorei(t.UNPACK_FLIP_Y_WEBGL, !0),
            t.texImage2D(t.TEXTURE_2D, 0, t.RGBA, t.RGBA, t.UNSIGNED_BYTE, a),
            (p.texture = x),
            (p.loaded = !0),
            (p.width = a.naturalWidth || 1),
            (p.height = a.naturalHeight || 1),
            K());
        };
        a.complete && a.naturalWidth > 0 ? P() : a.addEventListener("load", P, { once: !0 });
      }
      k();
    },
    k = () => {
      if (c) return;
      const s = r.getBoundingClientRect(),
        a = j(o);
      for (const d of v) {
        const p = d.root.getBoundingClientRect();
        ((d.x = p.left - s.left), (d.y = p.top - s.top - a), (d.width = p.width), (d.height = p.height));
      }
    },
    K = () => {
      c ||
        L !== -1 ||
        (L = requestAnimationFrame(() => {
          ((L = -1), k());
        }));
    };
  O();
  const N =
    typeof MutationObserver < "u"
      ? new MutationObserver(() => {
          O();
        })
      : null;
  N?.observe(o, { childList: !0, subtree: !0 });
  const M = () => {
      const s = Math.min(window.devicePixelRatio || 1, 2),
        a = Math.max(1, r.clientWidth),
        d = Math.max(1, r.clientHeight);
      ((G = a),
        (F = d),
        (e.width = Math.floor(a * s)),
        (e.height = Math.floor(d * s)),
        (e.style.width = `${a}px`),
        (e.style.height = `${d}px`),
        t.viewport(0, 0, e.width, e.height),
        fe(u, 0, a, d, 0),
        k());
    },
    B = (s) => {
      const a = s.detail?.delta;
      typeof a == "number" && (S = ce(S + ne * a, -X, X));
    };
  window.addEventListener(W, B);
  const J = () => {
      if (c) return;
      const s = j(o);
      (t.clearColor(0, 0, 0, 0),
        t.clear(t.COLOR_BUFFER_BIT),
        t.disable(t.DEPTH_TEST),
        t.enable(t.BLEND),
        t.blendFunc(t.SRC_ALPHA, t.ONE_MINUS_SRC_ALPHA),
        t.useProgram(l),
        t.bindVertexArray(y),
        t.uniformMatrix4fv(C, !1, u),
        t.uniform2f(z, G, F),
        (S *= ae),
        Math.abs(S) < 5e-5 && (S = 0));
      for (const a of v) {
        const d = a.textureEntry;
        if (!d.loaded || !d.texture) continue;
        const p = a.x,
          R = a.y + s,
          P = a.width,
          x = a.height;
        R + x < 0 ||
          R > F ||
          (me(i, p, R + x, P, -x),
          t.uniformMatrix4fv(U, !1, i),
          t.uniform1f(_, S),
          t.uniform2f(A, P, x),
          t.uniform2f(b, d.width, d.height),
          t.activeTexture(t.TEXTURE0),
          t.bindTexture(t.TEXTURE_2D, d.texture),
          t.uniform1i(E, 0),
          t.drawArrays(t.TRIANGLE_STRIP, 0, f),
          n && q(a.img));
      }
    },
    H = () => {
      J();
    };
  M();
  const V = typeof ResizeObserver < "u" ? new ResizeObserver(M) : null;
  return (
    V?.observe(r),
    window.addEventListener("resize", M, { passive: !0 }),
    D.ticker.add(H),
    () => {
      ((c = !0),
        D.ticker.remove(H),
        window.removeEventListener(W, B),
        window.removeEventListener("resize", M),
        V?.disconnect(),
        N?.disconnect(),
        L !== -1 && cancelAnimationFrame(L));
      for (const s of m.values()) s.texture && t.deleteTexture(s.texture);
      for (const s of v) {
        const a = I.get(s.img);
        a && ((s.img.style.opacity = a.opacity), (s.img.style.pointerEvents = a.pointerEvents));
      }
      (t.clearColor(0, 0, 0, 0),
        t.clear(t.COLOR_BUFFER_BIT),
        t.deleteProgram(l),
        t.deleteBuffer(g),
        t.deleteVertexArray(y));
    }
  );
}
function ye() {
  return { addDelta: () => {} };
}
function xe(e) {
  const r = e.querySelector("[data-work-detail-close]") ?? e.querySelector("[data-work-detail-back]"),
    o = e.querySelector("[data-work-detail-hero-image]"),
    n = e.querySelector("[data-work-detail-gallery]"),
    t = e.querySelector("[data-gallery-webgl-canvas]"),
    c = o?.closest("[data-gallery-item]") ?? null,
    l = [...e.querySelectorAll("[data-gallery-item]")].filter((h) => h !== c),
    u = [...e.querySelectorAll("[data-work-detail-line]")],
    i = [...e.querySelectorAll("[data-work-detail-reveal]")];
  return {
    backControl: r,
    galleryCanvas: t,
    galleryWrapper: n,
    heroFigure: c,
    heroImage: o,
    secondaryGalleryItems: l,
    dividerLines: u,
    revealItems: i,
  };
}
function Ee(e) {
  return !!(e && window.matchMedia("(min-width: 768px)").matches);
}
function we(e) {
  return e?.querySelector("[data-line]") ?? null;
}
function Te(e, r = {}) {
  if ((r.reduced ?? Z()) || !window.matchMedia("(min-width: 768px)").matches) return () => {};
  const n = e.querySelector("[data-work-detail-gallery]"),
    t = e.querySelector("[data-lenis-gallery-content]"),
    c = e.querySelector("[data-gallery-webgl-canvas]");
  if (!n || !t) return () => {};
  const l = ye(),
    u = Q({
      wrapper: n,
      content: t,
      eventsTarget: e,
      lerp: 0.09,
      overscroll: !1,
      virtualScroll: ({ deltaY: y, event: g }) => (l.addDelta(y * 1.05), g.cancelable && g.preventDefault(), !1),
    }),
    i = u.getLenis(),
    h = i && oe({ wrapper: n, content: t, lenis: i, virtualDrive: l }),
    f = c ? he({ canvas: c, wrapper: n, content: t, deferImageHide: r.deferTextureImageHide }) : null;
  return () => {
    (h?.(), f?.(), u.destroy());
  };
}
export { Te as a, we as b, Ee as c, xe as g };

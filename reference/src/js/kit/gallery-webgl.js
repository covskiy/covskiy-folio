import gsap from "gsap";
import { prefersReducedMotion } from "./motion.js";

/** Галерея кейсов: бесконечный виртуальный луп + WebGL-канвас с дисторшном.
    Порт чанка workDetailPanel (notes/chunks/workDetailPanel.CqkmY_CQ.js), параметры
    один в один. Отличие: вместо Lenis в режиме wrapper — свой wheel-обработчик на
    панеле (в оригинале virtualScroll Lenis нормализует колесо: deltaY * 1.05 +
    preventDefault; само движение крутит не Lenis, а собственный lerp-цикл oe). */

const APP_SCROLL = "app-scroll";
// из чанка: y = 0.14 (lerp позиции), g = 0.28 (сглаживание скорости)
const POSITION_LERP = 0.14;
const VELOCITY_LERP = 0.28;
// из чанка WebGL: ne = 0.009 (отклик на дельту), ae = 0.9 (затухание), X = 0.11 (кламп)
const SCROLL_GAIN = 0.009;
const SCROLL_DECAY = 0.9;
const SCROLL_MAX = 0.11;
// число сегментов квада (Y = 32) — плотность сетки для вершинной волны
const SEGMENTS = 32;

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const wrap = (v, m) => {
  if (m <= 0) return 0;
  const r = v % m;
  return r < 0 ? r + m : r;
};

/** Текущий translateY контента из inline-стиля (его пишет виртуальный луп). */
export function readContentTranslateY(el) {
  const t = el?.style.transform;
  if (!t || t === "none") return 0;
  const m = t.match(/translate3d\([^,]+,\s*([-0-9.]+)px/i);
  if (m) return Number.parseFloat(m[1]) || 0;
  const m2 = t.match(/translateY\(\s*([-0-9.]+)px/i);
  return (m2 && Number.parseFloat(m2[1])) || 0;
}

/** Бесконечный луп: клоны детей контента + измерение span (ee из чанка). */
function createLoopContent(content, viewportH) {
  const originals = Array.from(content.children).filter(
    (el) => el instanceof HTMLElement && !el.hasAttribute("data-gallery-loop-repeat"),
  );
  if (originals.length === 0) return null;

  const cloneOnce = () => {
    const frag = document.createDocumentFragment();
    for (const src of originals) {
      const copy = src.cloneNode(true);
      copy.setAttribute("data-gallery-loop-repeat", "true");
      copy.setAttribute("aria-hidden", "true");
      copy.style.pointerEvents = "none";
      for (const el of copy.querySelectorAll("a, button, input, [tabindex]")) el.setAttribute("tabindex", "-1");
      frag.appendChild(copy);
    }
    content.appendChild(frag);
  };
  const copyCount = () => {
    const clones = content.querySelectorAll("[data-gallery-loop-repeat]");
    return originals.length > 0 ? Math.round(clones.length / originals.length) : 0;
  };
  const measureSpan = () => {
    const first = content.querySelector("[data-gallery-loop-repeat]");
    return first && originals[0]
      ? first.offsetTop - originals[0].offsetTop
      : originals.reduce((sum, el) => sum + el.offsetHeight, 0);
  };
  // клонов столько, чтобы суммарная высота покрывала 2 высоты вьюпорта
  const ensureCopies = (span, viewport) => {
    if (span <= 0) return;
    const needed = Math.max(1, Math.ceil((viewport * 2) / span));
    for (let i = copyCount(); i < needed; i++) cloneOnce();
  };

  cloneOnce();
  let span = measureSpan();
  ensureCopies(span, viewportH);
  return {
    get loopSpan() {
      return span;
    },
    remeasure(viewport) {
      span = measureSpan();
      ensureCopies(span, viewport);
    },
    destroy() {
      for (const el of content.querySelectorAll("[data-gallery-loop-repeat]")) el.remove();
    },
  };
}

/** Виртуальный вертикальный луп: wheel-дельты → lerp-цель → transform контента,
    скорость уходит в событие app-scroll (oe из чанка). */
function createVirtualLoop({ wrapper, content, virtualDrive }) {
  const loop = createLoopContent(content, wrapper.clientHeight);
  let span = 0;
  let target = 0;
  let pos = 0;
  let applied = -9999;
  let last = 0;
  let vel = 0;

  virtualDrive.addDelta = (d) => {
    target += d;
  };

  const apply = (p) => {
    content.style.transform = `translate3d(0, ${-p}px, 0)`;
  };
  const remeasure = () => {
    loop?.remeasure(wrapper.clientHeight);
    span = loop?.loopSpan ?? 0;
    if (!loop && span <= 0) span = Math.max(0, content.scrollHeight - wrapper.clientHeight);
  };
  const wrapped = () => (loop && span > 0 ? wrap(pos, span) : clamp(pos, 0, span));
  const emit = (d) => {
    if (Math.abs(d) < 0.001) return;
    window.dispatchEvent(new CustomEvent(APP_SCROLL, { detail: { delta: d } }));
  };
  const tick = () => {
    pos = lerp(pos, target, POSITION_LERP);
    const p = wrapped();
    const delta = p - last;
    last = p;
    if (Math.abs(p - applied) > 0.01) {
      apply(p);
      applied = p;
    }
    vel += (delta - vel) * VELOCITY_LERP;
    emit(vel);
  };
  let rafId = -1;
  const queueRemeasure = () => {
    if (rafId !== -1) return;
    rafId = requestAnimationFrame(() => {
      rafId = -1;
      remeasure();
      applied = -9999;
    });
  };
  const reset = () => {
    remeasure();
    target = 0;
    pos = 0;
    last = 0;
    vel = 0;
    apply(0);
    applied = -9999;
  };

  reset();
  const initRaf = requestAnimationFrame(reset);
  window.addEventListener("load", reset, { once: true });
  const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(queueRemeasure) : null;
  ro?.observe(content);
  ro?.observe(wrapper);
  window.addEventListener("resize", queueRemeasure, { passive: true });
  gsap.ticker.add(tick);
  return () => {
    gsap.ticker.remove(tick);
    window.removeEventListener("resize", queueRemeasure);
    ro?.disconnect();
    cancelAnimationFrame(initRaf);
    if (rafId !== -1) cancelAnimationFrame(rafId);
    content.style.removeProperty("transform");
    loop?.destroy();
    virtualDrive.addDelta = () => {};
  };
}

const VERT = `#version 300 es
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
  // ортопроекция в пикселях; z = 0 (большие p.z клипают квад целиком)
  vec3 p = vec3(aPosition, 0.0);
  float globalX = uModel[3][0] + aPosition.x * uModel[0][0];
  float wave = sin((globalX / max(uViewportSize.x, 1.0)) * 3.141592653589793);
  float scroll = sign(uScroll) * pow(abs(uScroll), 1.15);
  float planeHeight = max(abs(uModel[1][1]), 1.0);
  float pixelDisplacement = wave * scroll * min(uViewportSize.x, uViewportSize.y) * 0.38;
  p.y += pixelDisplacement / planeHeight;
  gl_Position = uProjection * uModel * vec4(p, 1.0);
}`;

const FRAG = `#version 300 es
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
}`;

const compileShader = (gl, type, source) => {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("[gallery-webgl] Failed to create shader");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader) ?? "unknown";
    gl.deleteShader(shader);
    throw new Error(`[gallery-webgl] Shader compile: ${log}`);
  }
  return shader;
};

const buildProgram = (gl) => {
  const program = gl.createProgram();
  if (!program) throw new Error("[gallery-webgl] Failed to create program");
  const vs = compileShader(gl, gl.VERTEX_SHADER, VERT);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG);
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program) ?? "unknown";
    gl.deleteProgram(program);
    throw new Error(`[gallery-webgl] Program link: ${log}`);
  }
  return program;
};

// сетка-зигзаг TRIANGLE_STRIP: на каждый столбец 2 вершины (x, 0) и (x, 1)
const buildGrid = (segments) => {
  const data = [];
  for (let i = 0; i <= segments; i++) {
    const n = i / segments;
    data.push(n, 0, n, 0, n, 1, n, 1);
  }
  return new Float32Array(data);
};

// ортопроекция пиксельного пространства (fe из чанка: x∈[left,right]→NDC, y вниз)
const orthoPixelMatrix = (m, left, right, top, bottom) => {
  const ix = 1 / (left - right);
  const iy = 1 / (top - bottom);
  m.fill(0);
  m[0] = -2 * ix;
  m[5] = -2 * iy;
  m[10] = -0.5;
  m[12] = (left + right) * ix;
  m[13] = (bottom + top) * iy;
  m[15] = 1;
  return m;
};

// модель квада: перенос (tx, ty), масштаб (sx, sy) (me из чанка)
const modelMatrix = (m, tx, ty, sx, sy) => {
  m.fill(0);
  m[0] = sx;
  m[5] = sy;
  m[10] = 1;
  m[12] = tx;
  m[13] = ty;
  m[15] = 1;
  return m;
};

/** WebGL2-рендерер галереи: текстуры img[data-gallery-texture] рисуются квадами
    на позициях [data-gallery-webgl]-фигур, uScroll (волна) едет от app-scroll (he из чанка). */
function createGalleryWebGL({ canvas, wrapper, content, deferImageHide = false }) {
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: true });
  if (!gl) {
    console.warn("[gallery-webgl] WebGL2 unavailable");
    return () => {};
  }
  let destroyed = false;
  const program = buildProgram(gl);
  const projection = new Float32Array(16);
  const model = new Float32Array(16);
  const vao = gl.createVertexArray();
  const buffer = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, buildGrid(SEGMENTS), gl.STATIC_DRAW);
  const locPos = gl.getAttribLocation(program, "aPosition");
  const locUv = gl.getAttribLocation(program, "aUv");
  gl.enableVertexAttribArray(locPos);
  gl.vertexAttribPointer(locPos, 2, gl.FLOAT, false, 16, 0);
  gl.enableVertexAttribArray(locUv);
  gl.vertexAttribPointer(locUv, 2, gl.FLOAT, false, 16, 8);
  const uProjection = gl.getUniformLocation(program, "uProjection");
  const uModel = gl.getUniformLocation(program, "uModel");
  const uScroll = gl.getUniformLocation(program, "uScroll");
  const uTexture = gl.getUniformLocation(program, "uTexture");
  const uPlaneSizes = gl.getUniformLocation(program, "uPlaneSizes");
  const uTextureSize = gl.getUniformLocation(program, "uTextureSize");
  const uViewportSize = gl.getUniformLocation(program, "uViewportSize");

  const planes = [];
  const textures = new Map();
  let scroll = 0;
  let viewW = 1;
  let viewH = 1;
  let measureRaf = -1;
  const savedStyles = new WeakMap();

  const hideImage = (img) => {
    if (!savedStyles.has(img))
      savedStyles.set(img, { opacity: img.style.opacity, pointerEvents: img.style.pointerEvents });
    img.style.opacity = "0";
    img.style.pointerEvents = "none";
  };

  const collect = () => {
    planes.length = 0;
    for (const root of wrapper.querySelectorAll("[data-gallery-webgl]")) {
      const img = root.querySelector("img[data-gallery-texture]");
      if (!img) continue;
      if (!deferImageHide) hideImage(img);
      const key = img.currentSrc || img.src || img.getAttribute("src") || "";
      let entry = textures.get(key);
      if (!entry) {
        entry = { key, texture: null, loaded: false, width: 1, height: 1 };
        textures.set(key, entry);
      }
      planes.push({ root, img, textureEntry: entry, x: 0, y: 0, width: 0, height: 0 });
      const upload = () => {
        if (destroyed || entry.loaded) return;
        const texture = gl.createTexture();
        if (!texture) return;
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        entry.texture = texture;
        entry.loaded = true;
        entry.width = img.naturalWidth || 1;
        entry.height = img.naturalHeight || 1;
        scheduleMeasure();
      };
      if (img.complete && img.naturalWidth > 0) upload();
      else img.addEventListener("load", upload, { once: true });
    }
    measure();
  };

  // позиции плоскостей в координатах обёртки (минус текущий сдвиг контента)
  const measure = () => {
    if (destroyed) return;
    const wrapperRect = wrapper.getBoundingClientRect();
    const contentY = readContentTranslateY(content);
    for (const plane of planes) {
      const rect = plane.root.getBoundingClientRect();
      plane.x = rect.left - wrapperRect.left;
      plane.y = rect.top - wrapperRect.top - contentY;
      plane.width = rect.width;
      plane.height = rect.height;
    }
  };
  const scheduleMeasure = () => {
    if (destroyed || measureRaf !== -1) return;
    measureRaf = requestAnimationFrame(() => {
      measureRaf = -1;
      measure();
    });
  };

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    viewW = Math.max(1, wrapper.clientWidth);
    viewH = Math.max(1, wrapper.clientHeight);
    canvas.width = Math.floor(viewW * dpr);
    canvas.height = Math.floor(viewH * dpr);
    canvas.style.width = `${viewW}px`;
    canvas.style.height = `${viewH}px`;
    gl.viewport(0, 0, canvas.width, canvas.height);
    orthoPixelMatrix(projection, 0, viewW, viewH, 0);
    measure();
  };

  const onAppScroll = (e) => {
    const delta = e.detail?.delta;
    if (typeof delta === "number") scroll = clamp(scroll + SCROLL_GAIN * delta, -SCROLL_MAX, SCROLL_MAX);
  };

  const render = () => {
    if (destroyed) return;
    const contentY = readContentTranslateY(content);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(program);
    gl.bindVertexArray(vao);
    gl.uniformMatrix4fv(uProjection, false, projection);
    gl.uniform2f(uViewportSize, viewW, viewH);
    scroll *= SCROLL_DECAY;
    if (Math.abs(scroll) < 5e-5) scroll = 0;
    for (const plane of planes) {
      const entry = plane.textureEntry;
      if (!entry.loaded || !entry.texture) continue;
      const x = plane.x;
      const y = plane.y + contentY;
      const w = plane.width;
      const h = plane.height;
      if (y + h < 0 || y > viewH) continue;
      modelMatrix(model, x, y + h, w, -h);
      gl.uniformMatrix4fv(uModel, false, model);
      gl.uniform1f(uScroll, scroll);
      gl.uniform2f(uPlaneSizes, w, h);
      gl.uniform2f(uTextureSize, entry.width, entry.height);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, entry.texture);
      gl.uniform1i(uTexture, 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, (SEGMENTS + 1) * 2);
      if (deferImageHide) hideImage(plane.img);
    }
  };

  collect();
  // клоны лупа добавляются в контент позже — пересобираем плоскости
  const mo =
    typeof MutationObserver !== "undefined"
      ? new MutationObserver(() => {
          collect();
        })
      : null;
  mo?.observe(content, { childList: true, subtree: true });
  resize();
  const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(resize) : null;
  ro?.observe(wrapper);
  window.addEventListener("resize", resize, { passive: true });
  window.addEventListener(APP_SCROLL, onAppScroll);
  gsap.ticker.add(render);

  return () => {
    destroyed = true;
    gsap.ticker.remove(render);
    window.removeEventListener(APP_SCROLL, onAppScroll);
    window.removeEventListener("resize", resize);
    ro?.disconnect();
    mo?.disconnect();
    if (measureRaf !== -1) cancelAnimationFrame(measureRaf);
    for (const entry of textures.values()) entry.texture && gl.deleteTexture(entry.texture);
    for (const plane of planes) {
      const saved = savedStyles.get(plane.img);
      if (saved) {
        plane.img.style.opacity = saved.opacity;
        plane.img.style.pointerEvents = saved.pointerEvents;
      }
    }
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.deleteProgram(program);
    gl.deleteBuffer(buffer);
    gl.deleteVertexArray(vao);
  };
}
/** Сборщик элементов панели деталей (xe из чанка). */
export function collectDetailElements(panel) {
  const backControl =
    panel.querySelector("[data-work-detail-close]") ?? panel.querySelector("[data-work-detail-back]");
  const heroImage = panel.querySelector("[data-work-detail-hero-image]");
  const galleryWrapper = panel.querySelector("[data-work-detail-gallery]");
  const galleryCanvas = panel.querySelector("[data-gallery-webgl-canvas]");
  const heroFigure = heroImage?.closest("[data-gallery-item]") ?? null;
  const secondaryGalleryItems = [...panel.querySelectorAll("[data-gallery-item]")].filter((f) => f !== heroFigure);
  const dividerLines = [...panel.querySelectorAll("[data-work-detail-line]")];
  const revealItems = [...panel.querySelectorAll("[data-work-detail-reveal]")];
  return {
    backControl,
    galleryCanvas,
    galleryWrapper,
    heroFigure,
    heroImage,
    secondaryGalleryItems,
    dividerLines,
    revealItems,
  };
}

/** Канвас активен: элемент есть и вьюпорт md+ (Ee из чанка). */
export function isDesktopGallery(el) {
  return !!(el && window.matchMedia("(min-width: 768px)").matches);
}

/** Полный опыт галереи: wheel-луп + WebGL. Вне md+ или при reduced — ничего (Te из чанка). */
export function initGalleryExperience(panel, { reduced, deferTextureImageHide = false } = {}) {
  if ((reduced ?? prefersReducedMotion()) || !window.matchMedia("(min-width: 768px)").matches) return () => {};
  const wrapper = panel.querySelector("[data-work-detail-gallery]");
  const content = panel.querySelector("[data-lenis-gallery-content]");
  const canvas = panel.querySelector("[data-gallery-webgl-canvas]");
  if (!wrapper || !content) return () => {};

  const virtualDrive = { addDelta: () => {} };
  const onWheel = (e) => {
    virtualDrive.addDelta(e.deltaY * 1.05);
    if (e.cancelable) e.preventDefault();
  };
  panel.addEventListener("wheel", onWheel, { passive: false });
  const destroyLoop = createVirtualLoop({ wrapper, content, virtualDrive });
  const destroyGL = canvas
    ? createGalleryWebGL({ canvas, wrapper, content, deferImageHide: deferTextureImageHide })
    : null;
  return () => {
    destroyGL?.();
    destroyLoop();
    panel.removeEventListener("wheel", onWheel);
  };
}

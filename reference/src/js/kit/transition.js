import gsap from "gsap";
import { prefersReducedMotion } from "./motion.js";

/** Переход страниц: WebGL-диссолв поверх всего. См. notes/animations.md §7.
    Своя реализация: value-noise маска + smoothstep, цвет по маршруту. */

const VERT = `
attribute vec2 aPosition;
varying vec2 vUv;
void main() {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

const FRAG = `
precision mediump float;
varying vec2 vUv;
uniform float uProgress;
uniform vec3 uColor;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
void main() {
  float n = valueNoise(vUv * 5.0);
  float edge = 0.185;
  float dissolve = smoothstep(1.0 - uProgress - edge, 1.0 - uProgress + edge, n);
  gl_FragColor = vec4(uColor, 1.0 - dissolve);
}
`;

const FROM = 1.5;
const TO = -0.75;
const DURATION = 0.85;
const EASE = "power1.in";

const ROUTE_COLORS = { "/": "#262220", "/about": "#faf9f6", "/works": "#edeae6" };

let instance = null;

function createInstance() {
  const mount = document.getElementById("dissolve-mount") || document.body;
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "position:fixed;inset:0;width:100%;height:100%;z-index:120;pointer-events:none;visibility:hidden;";
  mount.appendChild(canvas);
  const gl = canvas.getContext("webgl") || canvas.getContext("experimental-webgl");
  if (!gl) throw new Error("WebGL not supported");

  const compile = (type, src) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) || "shader");
    return sh;
  };
  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || "link");
  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(prog, "aPosition");
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
  const uProgress = gl.getUniformLocation(prog, "uProgress");
  const uColor = gl.getUniformLocation(prog, "uColor");
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

  const resize = () => {
    const dpr = Math.min(devicePixelRatio, 2);
    canvas.width = Math.round(window.innerWidth * dpr);
    canvas.height = Math.round(window.innerHeight * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
  };
  resize();
  window.addEventListener("resize", resize);

  const state = { progress: FROM, color: [0, 0, 0], tween: null };
  const draw = () => {
    gl.uniform1f(uProgress, state.progress);
    gl.uniform3f(uColor, state.color[0], state.color[1], state.color[2]);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };

  return {
    setColor(hex) {
      state.color = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    },
    cover(onDone) {
      if (prefersReducedMotion()) return onDone?.();
      if (state.tween) state.tween.kill();
      canvas.style.visibility = "visible";
      draw();
      state.tween = gsap.to(state, {
        progress: TO,
        duration: DURATION,
        ease: EASE,
        onUpdate: draw,
        onComplete: () => {
          draw();
          state.tween = null;
          onDone?.();
        },
      });
    },
    reset() {
      if (state.tween) {
        state.tween.kill();
        state.tween = null;
      }
      state.progress = FROM;
      canvas.style.visibility = "hidden";
    },
    draw,
  };
}

function get() {
  if (!instance) instance = createInstance();
  return instance;
}

export function setTransitionColor(hex) {
  try {
    get().setColor(hex);
  } catch {}
}

export function coverThenNavigate(onCovered) {
  try {
    get().cover(onCovered);
  } catch {
    onCovered?.();
  }
}

export function resetTransition() {
  instance?.reset();
}

export function routeColor(url, fallback = "#edeae6") {
  let u;
  try {
    u = url instanceof URL ? url : new URL(url, window.location.href);
  } catch {
    return fallback;
  }
  if (u.origin !== window.location.origin) return fallback;
  // rebuild использует .html-суффиксы (vite MPA) — оригинал чистые пути
  const path = u.pathname.replace(/\.html$/, "").replace(/\/$/, "") || "/";
  if (path.startsWith("/works/") && path !== "/works") return "#faf9f6";
  return ROUTE_COLORS[path] ?? fallback;
}

/** Перехват кликов по внутренним ссылкам → диссолв → переход. */
export function initPageTransitions() {
  let running = false;
  const isModified = (e) => e.metaKey || e.ctrlKey || e.shiftKey || e.altKey;

  const internalTarget = (a) => {
    const href = a.getAttribute("href");
    if (!href || href.startsWith("#") || (a.target && a.target !== "_self") || a.hasAttribute("download") || a.closest("dialog")) return null;
    let url;
    try {
      url = new URL(href, window.location.href);
    } catch {
      return null;
    }
    if (url.origin !== window.location.origin || (url.protocol !== "http:" && url.protocol !== "https:")) return null;
    const current = new URL(window.location.href);
    if ((url.pathname === current.pathname && url.search === current.search && url.hash !== current.hash) || url.href === current.href) return null;
    return url;
  };

  const onClick = (e) => {
    if (e.defaultPrevented || e.button !== 0 || isModified(e)) return;
    const link = e.target instanceof Element && e.target.closest("a[href]");
    if (!link) return;
    const url = internalTarget(link);
    if (url && !running) {
      running = true;
      try {
        const color = link.dataset.transitionColor ?? routeColor(url);
        setTransitionColor(color);
        coverThenNavigate(() => window.location.assign(url.href));
        e.preventDefault();
      } catch {
        window.location.assign(url.href);
      }
    }
  };
  const onPageHide = () => {
    running = false;
    resetTransition();
  };

  document.addEventListener("click", onClick);
  window.addEventListener("pagehide", onPageHide);
  return () => {
    document.removeEventListener("click", onClick);
    window.removeEventListener("pagehide", onPageHide);
    resetTransition();
  };
}

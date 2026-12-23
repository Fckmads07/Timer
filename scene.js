/* =====================================================================
   3D instruments (raw WebGL, no library)
   One swarm of light points takes the shape of the open tab, and tells its time:
     clock     → 60 pillars around a tilted dial, the wave follows the seconds
     stopwatch → a wound coil, one turn of light per minute
     timer     → an hourglass; the sand on top is the time left
     pomodoro  → a core that fills up, with one moon per focus session
   Exposes window.Scene.draw(view, state), or nothing when WebGL is missing.
   ===================================================================== */
(() => {
  const canvas = document.getElementById("scene");
  const gl = canvas.getContext("webgl", { alpha: true, antialias: false, powerPreference: "low-power" });
  if (!gl) return;

  const VERTEX = `
precision highp float;
attribute vec4 a;                     // four random numbers, fixed for each point
uniform float uFrom, uTo, uMix, uT, uAspect, uScale, uSize;
uniform float uSec, uMin, uHour, uLap, uLeft, uDone, uSession, uFalling;
uniform vec2 uCenter, uTurn;          // turn = yaw, pitch given by the pointer
uniform vec3 uCool, uWarm;
varying vec3 vColor;
const float TAU = 6.2831853;

vec3 rotX(vec3 p, float r) { float c = cos(r), s = sin(r); return vec3(p.x, p.y * c + p.z * s, p.z * c - p.y * s); }
vec3 rotY(vec3 p, float r) { float c = cos(r), s = sin(r); return vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s); }
float again(float x, float k) { return fract(x * k + 0.137); } // one more random number out of an old one

// look.x = brightness, look.y = cool (0) to warm (1)
vec3 hand(float turn, float len, float width, float height) {
  float along = mix(-0.12, len, a.y), side = (a.z - 0.5) * width;
  float s = sin(turn), c = cos(turn);
  return vec3(s * along + c * side, c * along - s * side, height + (a.w - 0.5) * 0.03);
}
vec3 clockShape(out vec2 look) {
  vec3 p;
  if (a.x < 0.70) {
    float i = floor(a.y * 60.0), turn = i / 60.0 * TAU;
    float major = step(mod(i, 5.0), 0.5);
    float wave = exp(-mod(uSec - i, 60.0) * 0.22);
    float tall = 0.07 + 0.13 * major + 0.62 * wave;
    float r = 1.0 + (again(a.y, 60.0) - 0.5) * (0.05 + 0.06 * major);
    float w = (a.w - 0.5) * (0.022 + 0.02 * major);
    p = vec3(sin(turn + w) * r, cos(turn + w) * r, a.z * tall);
    look = vec2(0.13 + 0.05 * major + 0.24 * wave, clamp(wave * 1.8, 0.0, 1.0));
  } else if (a.x < 0.79) { p = hand(uMin,  0.82, 0.028, 0.16); look = vec2(0.26, 0.0); }
  else if (a.x < 0.87)   { p = hand(uHour, 0.50, 0.075, 0.08); look = vec2(0.24, 0.0); }
  else if (a.x < 0.91)   { p = hand(uSec / 60.0 * TAU, 0.92, 0.006, 0.26); look = vec2(0.20, 1.0); }
  else {
    float turn = a.y * TAU + uT * 0.05 * (0.5 + a.z), r = 1.16 + 0.5 * a.z * a.z;
    p = vec3(sin(turn) * r, cos(turn) * r, (a.w - 0.5) * 0.12);
    look = vec2(0.28 * (1.0 - a.z), 0.4);
  }
  return rotX(p, 0.92);
}
vec3 coilShape(out vec2 look) {
  float u = a.y, wind = u * TAU * 26.0 + uT * 0.6, r = 0.27 * (a.x < 0.8 ? 1.0 : sqrt(a.z) * 0.45);
  r += (a.w - 0.5) * 0.025;
  float lit = step(u, uLap), head = exp(-abs(uLap - u) * 60.0) * step(0.0001, uLap);
  float ring = 0.9 + cos(wind) * r * (1.0 + head * 0.5);
  float turn = u * TAU;
  look = vec2(0.20 + 0.42 * lit + 0.5 * head, lit * (0.35 + 0.65 * smoothstep(uLap - 0.45, uLap, u)));
  return rotX(vec3(sin(turn) * ring, cos(turn) * ring, sin(wind) * r), 0.5);
}
float glass(float y) { return 0.045 + 0.60 * smoothstep(0.0, 0.85, abs(y)); }
vec3 hourglassShape(out vec2 look) {
  float turn = a.w * TAU, y, r;
  if (a.x < 0.26) {                   // glass
    y = a.y * 2.0 - 1.0; r = glass(y) + 0.02;
    look = vec2(0.30, 0.0);
  } else if (a.x < 0.36) {            // the two rims
    y = a.y < 0.5 ? 1.02 : -1.02; r = 0.70 + (a.z - 0.5) * 0.09;
    look = vec2(0.34, 0.0);
  } else if (a.x < 0.42) {            // stream, only while it runs
    y = -fract(a.y + uT * 0.55) * 0.92; r = 0.018 * a.z;
    look = vec2(0.30 * uFalling, 1.0);
  } else {                            // sand: each grain leaves in its own turn
    float fall = smoothstep(-0.012, 0.012, a.y - uLeft);
    float edge = sqrt(again(a.x, 91.0));
    float high = 0.86 * sqrt(uLeft) * pow(a.z, 0.55);
    float heap = 0.80 * pow(max(1.0 - uLeft, 0.0), 0.6);
    float low = -0.97 + heap * a.z * (1.15 - 0.75 * edge);
    y = mix(high, low, fall);
    r = edge * mix(glass(high), glass(low), fall) * 0.92 * abs(fall * 2.0 - 1.0);
    look = vec2(0.46, 0.80 + 0.20 * again(a.x, 37.0));
  }
  return rotX(rotY(vec3(sin(turn) * r, y, cos(turn) * r), uT * 0.25), 0.22);
}
vec3 coreShape(out vec2 look) {
  vec3 p;
  if (a.x < 0.74) {                   // the core, filled from the bottom
    float y = a.y * 2.0 - 1.0, turn = a.z * TAU, r = sqrt(1.0 - y * y);
    float swell = 0.66 + 0.014 * sin(y * 9.0 + turn * 3.0 + uT * 1.3) - 0.10 * step(0.7, a.w) * a.w;
    float full = smoothstep(0.02, -0.02, a.y - uDone);
    p = vec3(sin(turn) * r, y, cos(turn) * r) * swell;
    look = vec2(0.26 + 0.34 * full, full * (0.7 + 0.3 * a.y));
    p = rotY(p, uT * 0.3);
  } else if (a.x < 0.90) {            // four moons
    float i = floor(a.y * 4.0), on = step(i + 0.5, uSession);
    float y = a.z * 2.0 - 1.0, turn = a.w * TAU, r = sqrt(1.0 - y * y);
    float orbit = i / 4.0 * TAU + uT * 0.22;
    p = vec3(sin(turn) * r, y, cos(turn) * r) * 0.10 + vec3(sin(orbit), 0.0, cos(orbit)) * 1.12;
    look = vec2(0.16 + 0.12 * on, on);
  } else {                            // their orbit
    float turn = a.y * TAU;
    p = vec3(sin(turn), (a.z - 0.5) * 0.012, cos(turn)) * 1.12;
    look = vec2(0.13, 0.0);
  }
  return rotX(p, 0.38);
}
vec3 shape(float id, out vec2 look) {
  if (id < 0.5) return clockShape(look);
  if (id < 1.5) return coilShape(look);
  if (id < 2.5) return hourglassShape(look);
  return coreShape(look);
}
void main() {
  vec2 look, before;
  vec3 p = shape(uTo, look);
  if (uMix < 1.0) {                   // points leave one after the other and swirl on the way
    vec3 q = shape(uFrom, before);
    float k = smoothstep(0.0, 1.0, clamp(uMix * 1.6 - a.w * 0.6, 0.0, 1.0));
    float away = sin(k * 3.14159);
    p = rotY(mix(q, p, k), away * 1.4) * (1.0 + away * 0.35 * (a.z - 0.3));
    look = mix(before, look, k);
  }
  p = rotX(rotY(p, uTurn.x), uTurn.y);
  float near = 3.6 / (3.6 - p.z);
  vec2 flat2 = p.xy * near * uScale;
  gl_Position = vec4(uCenter + vec2(flat2.x / uAspect, flat2.y), 0.0, 1.0);
  gl_PointSize = uSize * (0.6 + 0.9 * again(a.z, 53.0)) * near * near;
  float depth = clamp(0.62 + p.z * 0.42, 0.18, 1.2);
  vColor = mix(uCool, uWarm, look.y) * look.x * depth;
}`;

  const FRAGMENT = `
precision mediump float;
varying vec3 vColor;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float light = pow(max(1.0 - d, 0.0), 1.6);
  gl_FragColor = vec4(vColor * light, 0.0); // light only: it is added to the page behind
}`;

  function compile(type, source) {
    const s = gl.createShader(type);
    gl.shaderSource(s, source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }

  const COUNT = innerWidth < 700 ? 9000 : 17000;
  const points = Float32Array.from({ length: COUNT * 4 }, Math.random);
  let at; // uniform locations
  function setup() {
    const program = gl.createProgram();
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
    const a = gl.getAttribLocation(program, "a");
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 4, gl.FLOAT, false, 0, 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    at = new Proxy({}, { get: (seen, name) => (seen[name] ??= gl.getUniformLocation(program, name)) });
  }
  try { setup(); } catch (e) { console.warn("3D scene off:", e.message); return; }
  canvas.addEventListener("webglcontextlost", (e) => e.preventDefault());
  canvas.addEventListener("webglcontextrestored", setup);

  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const IDS = { clock: 0, stopwatch: 1, timer: 2, pomodoro: 3 };
  const MORPH_MS = 1500;
  let from = 0, to = null, changedAt = 0, clockT = 0, last = 0;
  let place = null; // where the shape sits, eased: { x, y, size } in CSS pixels
  let cool = null, warm = null;

  /* Pointer: a light parallax, and a drag to turn the object around */
  const aim = { x: 0, y: 0 }, turn = { x: 0, y: 0 };
  let grab = null;
  addEventListener("pointermove", (e) => {
    if (grab) {
      aim.x = grab.x + (e.clientX - grab.px) * 0.008;
      aim.y = grab.y + (e.clientY - grab.py) * 0.006;
    } else if (e.pointerType === "mouse") {
      aim.x = (e.clientX / innerWidth - 0.5) * 0.5;
      aim.y = (e.clientY / innerHeight - 0.5) * 0.25;
    }
  });
  addEventListener("pointerdown", (e) => {
    if (!e.target.closest?.(".stage")) return;
    grab = { x: aim.x, y: aim.y, px: e.clientX, py: e.clientY };
    document.body.classList.add("grabbing");
  });
  const release = () => {
    if (!grab) return;
    grab = null;
    aim.x = aim.y = 0;
    document.body.classList.remove("grabbing");
  };
  addEventListener("pointerup", release);
  addEventListener("pointercancel", release);

  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const ease = (now, goal, k) => (now ? now.map((v, i) => v + (goal[i] - v) * k) : goal);

  /** state: { sec, min, hour (turns in radians for min and hour), lap, left, done, session, falling, cool, warm } */
  function draw(view, state) {
    const stage = document.querySelector(".view.active .stage");
    const now = performance.now(), step = Math.min(now - last, 50);
    last = now;
    const still = reduceMotion.matches;
    if (!still) clockT += step / 1000;

    if (to === null) { from = to = IDS[view]; changedAt = -MORPH_MS; }
    else if (IDS[view] !== to) { from = to; to = IDS[view]; changedAt = now; }
    const morph = still ? 1 : Math.min(1, (now - changedAt) / MORPH_MS);

    const dpr = Math.min(devicePixelRatio || 1, 1.75);
    const W = Math.round(innerWidth * dpr), H = Math.round(innerHeight * dpr);
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    gl.viewport(0, 0, W, H);

    const box = stage.getBoundingClientRect();
    const goal = [box.left + box.width / 2, box.top + box.height / 2, Math.min(box.width, box.height * 1.1) / 2];
    // Glide between tabs only; stick to the page while it scrolls.
    place = morph < 1 ? ease(place, goal, 0.14) : goal;
    const k = still ? 1 : 0.08;
    cool = ease(cool, rgb(state.cool), k);
    warm = ease(warm, rgb(state.warm), k);
    turn.x += (aim.x - turn.x) * (still ? 1 : 0.09);
    turn.y += (aim.y - turn.y) * (still ? 1 : 0.09);

    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const f = (name, v) => gl.uniform1f(at[name], v);
    f("uFrom", from); f("uTo", to); f("uMix", morph); f("uT", clockT);
    f("uAspect", innerWidth / innerHeight);
    f("uScale", (place[2] / (innerHeight / 2)) * 0.80);
    f("uSize", dpr * Math.max(3.4, place[2] * 0.024));
    f("uSec", state.sec); f("uMin", state.min); f("uHour", state.hour);
    f("uLap", state.lap); f("uLeft", state.left); f("uDone", state.done);
    f("uSession", state.session); f("uFalling", state.falling ? 1 : 0);
    gl.uniform2f(at.uCenter, (place[0] / innerWidth) * 2 - 1, 1 - (place[1] / innerHeight) * 2);
    gl.uniform2f(at.uTurn, turn.x, turn.y);
    gl.uniform3fv(at.uCool, cool);
    gl.uniform3fv(at.uWarm, warm);
    gl.drawArrays(gl.POINTS, 0, COUNT);
  }

  window.Scene = { draw };
})();

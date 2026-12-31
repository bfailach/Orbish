// The light that Orby throws into the room: a dim halo behind every screen, in the
// colours of the light Orby has on. It breathes, turns slowly around the orb, and swells
// while Orby speaks or listens. One small shader at 30 pictures a second and at half the
// size of the window, because the language model needs the graphics card.

const SHADER = `
precision highp float;
uniform vec2 size, orb;
uniform float time, power, swell, span, strip;
uniform vec3 deep, middle, bright;
float hash(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
// From one colour of the light to the next, and back.
vec3 turn(float a) {
  a = fract(a) * 3.;
  float s = smoothstep(0., 1., fract(a));
  return a < 1. ? mix(deep, middle, s) : a < 2. ? mix(middle, bright, s) : mix(bright, deep, s);
}
void main() {
  vec2 d = (gl_FragCoord.xy - orb * size) / size.y;
  float r = length(d) / span, a = atan(d.y, d.x);
  // Without the orb in front, the middle must be even: all directions meet there.
  float around = .5 + (.3 * sin(a + time * .11) + .2 * sin(2. * a - time * .17 + 1.)) * smoothstep(0., 1.4, r);
  float reach = .62 + .1 * sin(time * .35) + .28 * around + .35 * swell;
  float fall = exp(-max(r - .8, 0.) / reach);
  vec3 c = mix(deep, turn(time * .012 + around * .45), .75) * fall * (.55 + .6 * around) * power;
  // The top of the window stays black, as the buttons that Windows draws there.
  c *= smoothstep(strip, strip * 2.5 + .001, 1. - gl_FragCoord.y / size.y);
  // Fine grain, without which so dim a light shows steps.
  float grain = hash(gl_FragCoord.xy + fract(time) * 61.) + hash(gl_FragCoord.yx + 17. + fract(time) * 37.) - 1.;
  gl_FragColor = vec4(pow(c, vec3(1. / 2.2)) + grain / 255., 1.);
}`;

export const POWER = 0.08; // chosen so that the softest text stays easy to read
const PAUSE = 30; // milliseconds between two pictures, at least
const NOWHERE = { x: 0.5, y: 0.6, span: 0.3 }; // the middle of the light on screens without the orb

const canvas = document.getElementById("lights");
let gl = null;
let places; // of the uniforms
let colors = null;
let wanted = false;
let broken = false; // no shader on this PC, or the graphics driver took it away
let running = false;
let voice = () => 0;
let swell = 0;
let time = 40;
let last = 0;
let looked = -Infinity; // when the orb was last looked for
let aim = NOWHERE;
let at = null;

function make() {
  gl = canvas.getContext("webgl", { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "low-power" });
  if (!gl) throw new Error("no WebGL");
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, "attribute vec2 at; void main() { gl_Position = vec4(at, 0, 1); }"], [gl.FRAGMENT_SHADER, SHADER]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(gl.getAttribLocation(program, "at"), 2, gl.FLOAT, false, 0, 0);
  places = Object.fromEntries(["size", "orb", "time", "power", "swell", "span", "strip", "deep", "middle", "bright"].map((name) => [name, gl.getUniformLocation(program, name)]));
  canvas.addEventListener("webglcontextlost", () => {
    broken = true;
    canvas.hidden = true;
  });
}

const linear = (color) => [1, 3, 5].map((i) => (parseInt(color.slice(i, i + 2), 16) / 255) ** 2.2);

/** The three colours of a light, made about equally bright, so that one strength suits every light. */
export const even = ([, ...three]) => three.slice(0, 3).map((color, i) => {
  const c = linear(color);
  const bright = 0.1 + 0.9 * (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]);
  return c.map((x) => (x * [0.62, 0.85, 1][i] * 0.32) / bright);
});

/** Where the orb is on the screen, as parts of the window. */
function find() {
  const box = document.querySelector(".stage")?.getBoundingClientRect();
  const orb = document.querySelector(".orb")?.offsetHeight;
  aim = box && orb ? { x: (box.left + box.width / 2) / innerWidth, y: 1 - (box.top + box.height / 2) / innerHeight, span: orb / 2 / innerHeight } : NOWHERE;
}

function draw(seconds) {
  // On a new screen the light glides to where the orb is now.
  const follow = at ? 1 - Math.exp(-2.5 * seconds) : 1;
  at = Object.fromEntries(Object.keys(aim).map((key) => [key, (at?.[key] ?? 0) + (aim[key] - (at?.[key] ?? 0)) * follow]));
  const width = Math.ceil(innerWidth / 2);
  const height = Math.ceil(innerHeight / 2);
  if (canvas.width !== width || canvas.height !== height) {
    Object.assign(canvas, { width, height });
    gl.viewport(0, 0, width, height);
  }
  gl.uniform2f(places.size, width, height);
  gl.uniform2f(places.orb, at.x, at.y);
  const strip = parseFloat(getComputedStyle(document.body).paddingTop) / innerHeight || 0;
  for (const [name, value] of Object.entries({ time, power: POWER, swell, span: at.span, strip })) gl.uniform1f(places[name], value);
  colors.forEach((color, i) => gl.uniform3fv(places[["deep", "middle", "bright"][i]], color));
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

function frame(now) {
  if (!wanted || broken) {
    running = false;
    return;
  }
  requestAnimationFrame(frame);
  if (now - last < PAUSE) return;
  const seconds = Math.min(0.1, (now - last) / 1000);
  last = now;
  time += seconds;
  swell += (voice() - swell) * (1 - Math.exp(-3 * seconds));
  if (now - looked > 250) {
    looked = now;
    find();
  }
  draw(seconds);
}

/** Changes the colours, to those of a light as the shop has them. */
export function colorLights(light) {
  colors = even(light.colors);
  if (gl && wanted && !running) draw(0);
}

/** Turns the lights on or off. `loud` tells from 0 to 1 how much is being said. */
export function showLights(on, loud = voice) {
  voice = loud;
  wanted = on && !broken;
  if (wanted && !gl) {
    try {
      make();
    } catch (error) {
      console.warn("No lights:", error);
      broken = true;
      wanted = false;
    }
  }
  canvas.hidden = !wanted;
  if (!wanted) return;
  looked = -Infinity;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    find();
    at = null;
    draw(0);
  } else if (!running) {
    running = true;
    last = performance.now();
    requestAnimationFrame(frame);
  }
}

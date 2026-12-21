// Where the creature's 12 tentacles go: plain numbers, no three.js, so tests and the chapter cameras in
// explore/content.js can use them. The same seed gives the same creature on every visit.
//
//   const layout = tentacleLayout();  layout[3].controls -> 4 points [x, y, z] of tentacle 4's curve
//   layout[3].tip -> the centre of its tip shape;  layout[3].direction -> the way it points;  layout[3].phase
//   sway(t, phase, seconds) -> the [x, y, z] offset the shader adds (the same sum, so tips can be followed)
import seededRandom from "./random.js";

export const TENTACLES = 12;
export const CORE_RADIUS = 10;
export const SWAY_AMPLITUDE = 3.2;
const ELEVATIONS = [-0.3, 0.08, 0.42];          // radians: each group of 3 fans out low, level and high

// [x, y, z] helpers.
const add = (a, b) => a.map((v, i) => v + b[i]);
const scale = (a, s) => a.map((v) => v * s);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => scale(a, 1 / Math.hypot(...a));

// The 12 tentacles: their 4 curve control points, tip-shape centre, direction and sway phase.
export function tentacleLayout(seed = 7) {
  const random = seededRandom(seed);
  const jitter = (size) => (random() - 0.5) * size;
  return Array.from({ length: TENTACLES }, (_, k) => {
    const azimuth = (k / TENTACLES) * Math.PI * 2 + 0.12 + jitter(0.12);
    const elevation = ELEVATIONS[k % 3] + jitter(0.1);
    const direction = [Math.cos(elevation) * Math.cos(azimuth), Math.sin(elevation),
      Math.cos(elevation) * Math.sin(azimuth)];
    const side = norm(cross(direction, [0, 1, 0]));
    const up = cross(side, direction);
    const length = 50 + random() * 8;
    const controls = [
      scale(direction, CORE_RADIUS * 0.8),
      add(add(scale(direction, 20), scale(side, jitter(10))), scale(up, jitter(6))),
      add(add(scale(direction, 34), scale(side, jitter(14))), scale(up, jitter(10))),
      add(scale(direction, length), scale(up, jitter(6))),
    ];
    const end = controls[3];
    const tip = add(end, scale(norm(add(end, scale(controls[2], -1))), 5.5));
    return { index: k, direction, controls, tip, phase: random() * Math.PI * 2 };
  });
}

// The sway offset at a point t (0 = at the core, 1 = at the tip) of a tentacle with `phase`, at `seconds`.
// The shaders in Connectome.js use the same formula (SWAY_GLSL), so the tip shapes and pulses move with the arm.
export function sway(t, phase, seconds) {
  const amount = SWAY_AMPLITUDE * Math.pow(t, 1.3);
  return [
    amount * Math.sin(seconds * 0.55 + phase + t * 2.6),
    amount * 0.6 * Math.sin(seconds * 0.42 + phase * 1.7 + t * 3.1),
    amount * Math.cos(seconds * 0.5 + phase * 0.9 + t * 2.2),
  ];
}

// The camera for a module chapter: outside its tip, a little above and to one side, looking at the tip (so the
// bright core sits off to the side, not right behind the tip shape).
export function tipView(tentacle, distance = 22, lift = 5, aside = 12) {
  const side = norm(cross([0, 1, 0], tentacle.direction));
  const camera = add(add(add(tentacle.tip, scale(tentacle.direction, distance)), scale(side, aside)), [0, lift, 0]);
  return { camera: camera.map((v) => Math.round(v * 10) / 10), target: tentacle.tip.map((v) => Math.round(v * 10) / 10) };
}

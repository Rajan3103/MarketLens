// The main creature of /explore: a glowing core with 12 swaying tentacles (one per module, coloured by its group),
// bright pulses running along them like price ticks, and a small particle sculpture at each tip.
// Plain three.js, no React. Everything that moves every frame (breathing, swaying, shimmer) happens in the shaders;
// the computer only moves the few hundred pulse dots. The same seed draws the same creature on every visit.
//
//   const creature = stage.add(new Connectome());
//   creature.setFocus(3); creature.firePulse(3, { reverse: true }); creature.flashPoint(1, 5); creature.burst(40);
//
// Public methods (later steps use only these): tipPosition, setFocus, setTentacleDim, firePulse, burst, flashPoint,
// morphTip, setFrozen, setAlert, pulsesInFlight.
import * as THREE from "three";

import { chapters } from "../content.js";
import seededRandom from "./random.js";
import { CORE_RADIUS, SWAY_AMPLITUDE, TENTACLES, sway, tentacleLayout } from "./layout.js";
import { TIP_POINTS, fitPoints, tipShape } from "./tipShapes.js";

// The accent colours of explore.css, for the shaders.
const HEX = { cyan: "#38bdf8", violet: "#c084fc", emerald: "#34d399", gold: "#facc15", rose: "#f43f5e" };
const CORE_POINTS = 6000;              // halved on phones and weak devices (particleScale 0.5)
const TENTACLE_POINTS = 600;
const PULSE_POOL = 400;
const PULSES_PER_SECOND = 28;
const LOOKUP = 256;                   // points kept per tentacle curve, for placing pulses
const FLASHES = 4;                    // how many tip flashes can glow at the same time
const FOCUS_BRIGHT = 1.6;
const FOCUS_OTHERS = 0.3;
const DIMMED = 0.15;
const BURST_BLOOM = 1.2;              // extra bloom strength at the start of a burst

// The GLSL shared by every part: time, sizes, per-tentacle brightness and phase, the rose alert, and sway(),
// which is the same sum as sway() in layout.js (so tipPosition() follows what is drawn).
const COMMON = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uDim[${TENTACLES}];
  uniform float uPhase[${TENTACLES}];
  uniform float uAlert;
  uniform float uSway;                // 1 = swaying and wobbling, 0 = still (reduced motion)
  const vec3 ROSE = vec3(0.957, 0.247, 0.369);
  vec3 sway(float t, float phase) {
    float amount = ${SWAY_AMPLITUDE.toFixed(2)} * pow(t, 1.3) * uSway;
    return vec3(amount * sin(uTime * 0.55 + phase + t * 2.6),
                amount * 0.6 * sin(uTime * 0.42 + phase * 1.7 + t * 3.1),
                amount * cos(uTime * 0.5 + phase * 0.9 + t * 2.2));
  }
  // Points very close to the camera fade out, so they don't become big blurry blobs in front of the view.
  float nearFade(float viewZ) {
    return smoothstep(6.0, 22.0, -viewZ);
  }
  float pointSize(float size, float viewZ) {
    return min(size * uPixelRatio * (300.0 / -viewZ), 28.0 * uPixelRatio);
  }
`;

// A soft round dot in the colour and brightness the vertex shader chose.
const DOT = /* glsl */ `
  varying vec3 vColour;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float alpha = smoothstep(0.5, 0.05, d) * vAlpha;
    if (alpha < 0.003) discard;
    gl_FragColor = vec4(vColour, alpha);
  }
`;

// The core: each point breathes in and out a little and wobbles.
const CORE_VERTEX = /* glsl */ `
  ${COMMON}
  attribute float aPhase;
  attribute float aSize;
  attribute vec3 aColour;
  varying vec3 vColour;
  varying float vAlpha;
  void main() {
    vec3 wobble = vec3(sin(uTime * 0.7 + aPhase * 3.1), sin(uTime * 0.9 + aPhase * 1.7), cos(uTime * 0.8 + aPhase * 2.3));
    vec3 p = position * (1.0 + 0.05 * uSway * sin(uTime * 1.1 + aPhase)) + wobble * 0.25 * uSway;
    vec4 view = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * view;
    vColour = mix(aColour, ROSE, uAlert);
    vAlpha = (0.16 + 0.07 * sin(uTime * 1.3 + aPhase * 5.0)) * nearFade(view.z);
    gl_PointSize = pointSize(aSize, view.z);
  }
`;

// The tentacles: sway, a shimmer running outwards, and the tentacle's brightness (focus and dim).
const TENTACLE_VERTEX = /* glsl */ `
  ${COMMON}
  attribute float aT;
  attribute float aTentacle;
  attribute float aSize;
  attribute vec3 aColour;
  varying vec3 vColour;
  varying float vAlpha;
  void main() {
    int k = int(aTentacle + 0.5);
    vec3 p = position + sway(aT, uPhase[k]);
    vec4 view = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * view;
    float shimmer = 0.75 + 0.25 * sin(aT * 30.0 - uTime * 3.0 + uPhase[k]);
    vColour = mix(aColour, ROSE, uAlert);
    vAlpha = 0.7 * uDim[k] * shimmer * nearFade(view.z);
    gl_PointSize = pointSize(aSize * (0.75 + 0.25 * min(uDim[k], 1.4)), view.z);
  }
`;

// The tip sculptures: each faces outwards, rocks gently, follows the swaying tip and can flash one part.
const TIP_VERTEX = /* glsl */ `
  ${COMMON}
  uniform vec3 uTip[${TENTACLES}];
  uniform vec3 uRight[${TENTACLES}];
  uniform vec3 uUp[${TENTACLES}];
  uniform vec3 uOut[${TENTACLES}];
  uniform vec3 uFlash[${FLASHES}];          // (tentacle, part, start time)
  attribute float aTentacle;
  attribute float aGroup;
  attribute vec3 aColour;
  varying vec3 vColour;
  varying float vAlpha;
  void main() {
    int k = int(aTentacle + 0.5);
    float rock = 0.35 * sin(uTime * 0.3 + uPhase[k]);
    vec3 l = vec3(position.x * cos(rock) + position.z * sin(rock), position.y, -position.x * sin(rock) + position.z * cos(rock));
    vec3 p = uTip[k] + l.x * uRight[k] + l.y * uUp[k] + l.z * uOut[k] + sway(1.0, uPhase[k]);
    vec4 view = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * view;
    float flash = 0.0;
    for (int f = 0; f < ${FLASHES}; f++) {
      if (abs(uFlash[f].x - aTentacle) < 0.5 && abs(uFlash[f].y - aGroup) < 0.5) {
        flash = max(flash, exp(-max(uTime - uFlash[f].z, 0.0) * 2.5));
      }
    }
    vColour = mix(mix(aColour, vec3(1.0), flash * 0.6), ROSE, uAlert);
    vAlpha = min(0.85 * min(uDim[k], 1.1) + flash * 1.2, 1.8);
    gl_PointSize = pointSize(1.5 * (1.0 + flash * 1.5), view.z);
  }
`;

// The pulses: bright dots; the computer moves them along the curve, the shader adds the same sway.
const PULSE_VERTEX = /* glsl */ `
  ${COMMON}
  attribute float aT;
  attribute float aTentacle;
  attribute float aSize;
  attribute vec3 aColour;
  varying vec3 vColour;
  varying float vAlpha;
  void main() {
    int k = int(aTentacle + 0.5);
    vec3 p = position + sway(aT, uPhase[k]);
    vec4 view = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * view;
    vColour = mix(aColour, ROSE, uAlert);
    vAlpha = aSize > 0.0 ? nearFade(view.z) : 0.0;
    gl_PointSize = pointSize(aSize, view.z);
  }
`;

// The colour name of each module's tentacle, from its chapter in content.js (05 to 16).
function moduleColours() {
  const names = new Array(TENTACLES).fill("cyan");
  for (const chapter of chapters) if (chapter.module != null) names[chapter.module] = chapter.accent;
  return names.map((name) => new THREE.Color(HEX[name] || HEX.cyan));
}

// A Points object drawn with additive glow and one of the shaders above.
function glowPoints(geometry, vertexShader, uniforms) {
  const material = new THREE.ShaderMaterial({
    vertexShader, fragmentShader: DOT, uniforms, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;                  // the shaders move points, so three.js can't know the bounds
  return points;
}

// Put Float32Arrays on a geometry as attributes: { name: [array, itemSize] }.
function geometryWith(attributes) {
  const geometry = new THREE.BufferGeometry();
  for (const [name, [array, size]] of Object.entries(attributes)) {
    geometry.setAttribute(name, new THREE.BufferAttribute(array, size));
  }
  return geometry;
}

export default class Connectome extends THREE.EventDispatcher {
  // Build the core, tentacles, tips and pulses (`seed` picks the creature's shape; the default is the site's).
  // `particleScale` 0.5 halves the core and tentacle points (phones, weak devices); `still` (reduced motion) stops
  // the swaying, the core's turning and the automatic pulses (burst and firePulse still work).
  constructor({ seed = 7, particleScale = 1, still = false } = {}) {
    super();
    this.corePoints = Math.round(CORE_POINTS * particleScale);
    this.tentaclePoints = Math.round(TENTACLE_POINTS * particleScale);
    this.still = still;
    this.layout = tentacleLayout(seed);
    this.random = seededRandom(seed * 101);
    this.colours = moduleColours();
    this.seconds = 0;
    this.focus = null;
    this.dimmed = new Array(TENTACLES).fill(false);
    this.frozen = false;
    this.alert = false;
    this.flash = 0;
    this.spawnDebt = 0;
    this.nextFlash = 0;
    this.morphs = [];

    const tipBasis = this.layout.map((tentacle) => {
      const out = new THREE.Vector3(...tentacle.direction).normalize();
      const right = new THREE.Vector3(0, 1, 0).cross(out).normalize();
      return { out, right, up: new THREE.Vector3().crossVectors(out, right) };
    });
    this.uniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
      uDim: { value: new Array(TENTACLES).fill(1) },
      uPhase: { value: this.layout.map((tentacle) => tentacle.phase) },
      uAlert: { value: 0 },
      uSway: { value: still ? 0 : 1 },
      uTip: { value: this.layout.map((tentacle) => new THREE.Vector3(...tentacle.tip)) },
      uRight: { value: tipBasis.map((basis) => basis.right) },
      uUp: { value: tipBasis.map((basis) => basis.up) },
      uOut: { value: tipBasis.map((basis) => basis.out) },
      uFlash: { value: Array.from({ length: FLASHES }, () => new THREE.Vector3(-1, -1, -100)) },
    };

    this.object = new THREE.Group();
    this.core = glowPoints(this.buildCore(), CORE_VERTEX, this.uniforms);
    this.tentacles = glowPoints(this.buildTentacles(), TENTACLE_VERTEX, this.uniforms);
    this.tips = glowPoints(this.buildTips(), TIP_VERTEX, this.uniforms);
    this.pulses = glowPoints(this.buildPulses(), PULSE_VERTEX, this.uniforms);
    this.object.add(this.core, this.tentacles, this.tips, this.pulses);
  }

  // About 6,000 points on a Fibonacci sphere with a little noise, cyan mixed with violet (and a few white specks).
  buildCore() {
    const random = this.random;
    const points = this.corePoints;
    const positions = new Float32Array(points * 3);
    const colours = new Float32Array(points * 3);
    const sizes = new Float32Array(points);
    const phases = new Float32Array(points);
    const cyan = new THREE.Color(HEX.cyan);
    const violet = new THREE.Color(HEX.violet);
    const white = new THREE.Color("#e0f2fe");
    const colour = new THREE.Color();
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < points; i++) {
      const y = 1 - (2 * (i + 0.5)) / points;
      const ring = Math.sqrt(1 - y * y);
      const angle = i * golden;
      const radius = CORE_RADIUS * (0.75 + 0.25 * Math.cbrt(random()));
      const noise = () => (random() - 0.5) * 0.8;
      positions.set([Math.cos(angle) * ring * radius + noise(), y * radius + noise(),
        Math.sin(angle) * ring * radius + noise()], i * 3);
      colour.copy(cyan).lerp(violet, Math.min(1, Math.max(0, 0.5 + y * 0.35 + (random() - 0.5) * 0.6)));
      if (random() < 0.03) colour.copy(white);
      colours.set([colour.r, colour.g, colour.b], i * 3);
      sizes[i] = 0.6 + random() * 0.7;
      phases[i] = random() * Math.PI * 2;
    }
    return geometryWith({ position: [positions, 3], aColour: [colours, 3], aSize: [sizes, 1], aPhase: [phases, 1] });
  }

  // 12 × 600 points along the tentacle curves, thick at the core and thin at the tip, in one geometry.
  // Also keeps LOOKUP points per curve so pulses can be placed without asking the curve every frame.
  buildTentacles() {
    const random = this.random;
    const perTentacle = this.tentaclePoints;
    const count = TENTACLES * perTentacle;
    const positions = new Float32Array(count * 3);
    const colours = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const ts = new Float32Array(count);
    const index = new Float32Array(count);
    this.lookup = new Float32Array(TENTACLES * LOOKUP * 3);
    const point = new THREE.Vector3();
    this.layout.forEach((tentacle, k) => {
      const curve = new THREE.CatmullRomCurve3(tentacle.controls.map((p) => new THREE.Vector3(...p)));
      for (let s = 0; s < LOOKUP; s++) {
        curve.getPoint(s / (LOOKUP - 1), point);
        this.lookup.set([point.x, point.y, point.z], (k * LOOKUP + s) * 3);
      }
      for (let j = 0; j < perTentacle; j++) {
        const i = k * perTentacle + j;
        const t = Math.min(1, Math.max(0, (j + random()) / perTentacle));
        curve.getPoint(t, point);
        const spread = 1.8 * (1 - t) + 0.25;
        const u = random() * 2 - 1;
        const a = random() * Math.PI * 2;
        const d = spread * Math.sqrt(random());
        const s = Math.sqrt(1 - u * u);
        positions.set([point.x + d * s * Math.cos(a), point.y + d * u, point.z + d * s * Math.sin(a)], i * 3);
        const colour = this.colours[k];
        colours.set([colour.r, colour.g, colour.b], i * 3);
        sizes[i] = 2.2 - 1.3 * t;
        ts[i] = t;
        index[i] = k;
      }
    });
    return geometryWith({ position: [positions, 3], aColour: [colours, 3], aSize: [sizes, 1], aT: [ts, 1],
      aTentacle: [index, 1] });
  }

  // 12 tip sculptures (tipShapes.js) of TIP_POINTS points each; position holds each point's place in its shape.
  buildTips() {
    const count = TENTACLES * TIP_POINTS;
    const positions = new Float32Array(count * 3);
    const colours = new Float32Array(count * 3);
    const groups = new Float32Array(count);
    const index = new Float32Array(count);
    for (let k = 0; k < TENTACLES; k++) {
      const shape = tipShape(k);
      const colour = this.colours[k].clone().lerp(new THREE.Color("#ffffff"), 0.25);
      for (let j = 0; j < TIP_POINTS; j++) {
        const i = k * TIP_POINTS + j;
        positions.set(shape.points[j], i * 3);
        colours.set([colour.r, colour.g, colour.b], i * 3);
        groups[i] = shape.groups[j];
        index[i] = k;
      }
    }
    return geometryWith({ position: [positions, 3], aColour: [colours, 3], aGroup: [groups, 1],
      aTentacle: [index, 1] });
  }

  // A pool of pulse dots, all hidden (size 0) until one is fired.
  buildPulses() {
    this.pulse = {
      alive: new Uint8Array(PULSE_POOL),
      tentacle: new Uint8Array(PULSE_POOL),
      progress: new Float32Array(PULSE_POOL),
      speed: new Float32Array(PULSE_POOL),
      reverse: new Uint8Array(PULSE_POOL),
    };
    const geometry = geometryWith({
      position: [new Float32Array(PULSE_POOL * 3), 3], aColour: [new Float32Array(PULSE_POOL * 3), 3],
      aSize: [new Float32Array(PULSE_POOL), 1], aT: [new Float32Array(PULSE_POOL), 1],
      aTentacle: [new Float32Array(PULSE_POOL), 1],
    });
    for (const name of ["position", "aColour", "aSize", "aT", "aTentacle"]) {
      geometry.getAttribute(name).setUsage(THREE.DynamicDrawUsage);
    }
    return geometry;
  }

  // Where the tip of tentacle i is right now (with its sway), as a THREE.Vector3 in the scene.
  tipPosition(i) {
    const offset = sway(1, this.layout[i].phase, this.seconds).map((v) => v * this.uniforms.uSway.value);
    return new THREE.Vector3(...this.layout[i].tip).add(new THREE.Vector3(...offset));
  }

  // Make tentacle i brighter and the others 30%; null puts every tentacle back to normal.
  setFocus(i) {
    this.focus = i == null ? null : i;
  }

  // Dim one tentacle (or bring it back); a dimmed tentacle's pulses vanish and no new ones start on it.
  setTentacleDim(i, dimmed) {
    this.dimmed[i] = Boolean(dimmed);
    if (!dimmed) return;
    const { alive, tentacle } = this.pulse;
    for (let p = 0; p < PULSE_POOL; p++) if (alive[p] && tentacle[p] === i) this.killPulse(p);
  }

  // Send one pulse along tentacle i: outwards, or inwards with reverse; colour "emerald", "rose" or any CSS colour.
  // Returns false when nothing was sent (tentacle dimmed, creature frozen or all pulses busy).
  firePulse(i, { reverse = false, color, speed } = {}) {
    if (this.dimmed[i] || this.frozen) return false;
    const { alive, tentacle, progress, reverse: backwards } = this.pulse;
    const p = alive.indexOf(0);
    if (p < 0) return false;
    alive[p] = 1;
    tentacle[p] = i;
    backwards[p] = reverse ? 1 : 0;
    progress[p] = reverse ? 1 : 0;
    this.pulse.speed[p] = speed ?? 0.35 + this.random() * 0.25;
    const colour = new THREE.Color(HEX[color] || color || (this.random() < 0.5 ? HEX.emerald : HEX.rose));
    this.pulses.geometry.getAttribute("aColour").setXYZ(p, colour.r, colour.g, colour.b);
    this.pulses.geometry.getAttribute("aTentacle").setX(p, i);
    this.placePulse(p);
    return true;
  }

  // Fire `count` pulses spread over all (not dimmed) tentacles, with a short flash of extra glow.
  // Sends a "burst" event ({ type: "burst", count }) that the page can listen to.
  burst(count = 36) {
    const open = this.layout.map((tentacle) => tentacle.index).filter((k) => !this.dimmed[k]);
    if (!open.length || this.frozen) return 0;
    let sent = 0;
    for (let n = 0; n < count; n++) {
      if (this.firePulse(open[n % open.length], { speed: 0.5 + this.random() * 0.35 })) sent += 1;
    }
    this.flash = 1;
    this.dispatchEvent({ type: "burst", count: sent });
    return sent;
  }

  // Light up part `index` of tentacle i's tip sculpture for a moment (a strike rung 0-10, an ETF orb 0-4, ...).
  flashPoint(i, index) {
    this.uniforms.uFlash.value[this.nextFlash].set(i, index, this.seconds);
    this.nextFlash = (this.nextFlash + 1) % FLASHES;
  }

  // Change tentacle i's tip sculpture into a new shape (a list of [x, y, z] points about 8 units across) over `ms`.
  morphTip(i, points, ms = 600) {
    const attribute = this.tips.geometry.getAttribute("position");
    const from = attribute.array.slice(i * TIP_POINTS * 3, (i + 1) * TIP_POINTS * 3);
    const to = new Float32Array(fitPoints(points).flat());
    this.morphs = this.morphs.filter((morph) => morph.tentacle !== i);
    this.morphs.push({ tentacle: i, from, to, start: this.seconds, length: Math.max(ms, 1) / 1000 });
  }

  // Freeze: no new pulses start and the pulses already travelling stop where they are. false lets them go again.
  setFrozen(frozen) {
    this.frozen = Boolean(frozen);
  }

  // Alert: the whole creature turns rose (fades over about half a second). false brings the colours back.
  setAlert(alert) {
    this.alert = Boolean(alert);
  }

  // How many pulses are travelling (or stopped by a freeze) right now.
  pulsesInFlight() {
    let count = 0;
    for (let p = 0; p < PULSE_POOL; p++) count += this.pulse.alive[p];
    return count;
  }

  // Hide pulse p and give it back to the pool.
  killPulse(p) {
    this.pulse.alive[p] = 0;
    this.pulses.geometry.getAttribute("aSize").setX(p, 0);
  }

  // Put pulse p at its place on the curve, a little bigger in the middle of its trip than at the ends.
  placePulse(p) {
    const k = this.pulse.tentacle[p];
    const t = this.pulse.progress[p];
    const at = t * (LOOKUP - 1);
    const s = Math.min(Math.floor(at), LOOKUP - 2);
    const f = at - s;
    const a = (k * LOOKUP + s) * 3;
    const b = a + 3;
    const look = this.lookup;
    const geometry = this.pulses.geometry;
    geometry.getAttribute("position").setXYZ(p, look[a] + (look[b] - look[a]) * f,
      look[a + 1] + (look[b + 1] - look[a + 1]) * f, look[a + 2] + (look[b + 2] - look[a + 2]) * f);
    geometry.getAttribute("aT").setX(p, t);
    geometry.getAttribute("aSize").setX(p, 2.2 + 2.6 * Math.sqrt(Math.sin(Math.PI * Math.min(Math.max(t, 0), 1))));
  }

  // Every frame: brightness and alert fade towards their targets, new pulses start, pulses move, tips morph,
  // and the burst glow fades.
  update(seconds, delta, stage) {
    this.seconds = seconds;
    const u = this.uniforms;
    u.uTime.value = seconds;
    const ease = 1 - Math.exp(-delta * 4);
    for (let k = 0; k < TENTACLES; k++) {
      let target = this.focus == null ? 1 : k === this.focus ? FOCUS_BRIGHT : FOCUS_OTHERS;
      if (this.dimmed[k]) target *= DIMMED;
      u.uDim.value[k] += (target - u.uDim.value[k]) * ease;
    }
    u.uAlert.value += ((this.alert ? 1 : 0) - u.uAlert.value) * (1 - Math.exp(-delta * 5));
    if (!this.still) this.core.rotation.y = seconds * 0.05;

    if (!this.frozen) {
      if (!this.still) this.spawnDebt += delta * PULSES_PER_SECOND;
      while (this.spawnDebt >= 1) {
        this.spawnDebt -= 1;
        const k = Math.floor(this.random() * TENTACLES);
        if (!this.dimmed[k]) this.firePulse(k, { reverse: this.random() < 0.3 });
      }
      const { alive, progress, speed, reverse } = this.pulse;
      for (let p = 0; p < PULSE_POOL; p++) {
        if (!alive[p]) continue;
        progress[p] += (reverse[p] ? -1 : 1) * speed[p] * delta;
        if (progress[p] > 1 || progress[p] < 0) this.killPulse(p);
        else this.placePulse(p);
      }
    }
    const geometry = this.pulses.geometry;
    for (const name of ["position", "aColour", "aSize", "aT", "aTentacle"]) geometry.getAttribute(name).needsUpdate = true;

    if (this.morphs.length) {
      const attribute = this.tips.geometry.getAttribute("position");
      this.morphs = this.morphs.filter((morph) => {
        const t = Math.min((seconds - morph.start) / morph.length, 1);
        const e = t * t * (3 - 2 * t);
        const offset = morph.tentacle * TIP_POINTS * 3;
        for (let j = 0; j < morph.to.length; j++) {
          attribute.array[offset + j] = morph.from[j] + (morph.to[j] - morph.from[j]) * e;
        }
        attribute.needsUpdate = true;
        return t < 1;
      });
    }

    if (stage?.bloom) {
      this.baseBloom ??= stage.bloom.strength;
      this.flash = Math.max(0, this.flash - delta * 2.2);
      stage.bloom.strength = this.baseBloom + this.flash * BURST_BLOOM;
    }
  }

  // Points keep their size on screens with more pixels per inch.
  resize(width, height, ratio) {
    this.uniforms.uPixelRatio.value = ratio;
  }

  // Free the geometries and materials on the graphics card.
  dispose() {
    for (const points of [this.core, this.tentacles, this.tips, this.pulses]) {
      points.geometry.dispose();
      points.material.dispose();
    }
  }
}

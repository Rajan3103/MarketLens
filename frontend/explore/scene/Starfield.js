// The dusty background of /explore: about 4,000 tiny far-away points in soft blues and pinks that twinkle and
// slowly drift (the whole field turns a little). One draw call; soft round points drawn by a small shader.
import * as THREE from "three";

import seededRandom from "./random";

const COLOURS = ["#7dd3fc", "#93c5fd", "#c4b5fd", "#f9a8d4", "#e0f2fe"];

const VERTEX = /* glsl */ `
  attribute float size;
  attribute float phase;
  attribute vec3 colour;
  uniform float uTime;
  uniform float uPixelRatio;
  varying vec3 vColour;
  varying float vTwinkle;
  void main() {
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * view;
    vTwinkle = 0.55 + 0.45 * sin(uTime * 0.8 + phase);
    vColour = colour;
    gl_PointSize = size * uPixelRatio * (300.0 / -view.z);
  }
`;

const FRAGMENT = /* glsl */ `
  varying vec3 vColour;
  varying float vTwinkle;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float alpha = smoothstep(0.5, 0.0, d);           // a soft round dot
    gl_FragColor = vec4(vColour, alpha * vTwinkle * 0.85);
  }
`;

export default class Starfield {
  // Place `count` points in a big hollow ball around the scene (radius `inner` to `outer`).
  // `still` (reduced motion): the field does not turn (the points still twinkle).
  constructor({ count = 4000, inner = 260, outer = 760, seed = 11, still = false } = {}) {
    this.still = still;
    const random = seededRandom(seed);
    const positions = new Float32Array(count * 3);
    const colours = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    const colour = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const radius = inner + (outer - inner) * Math.sqrt(random());
      const theta = random() * Math.PI * 2;
      const cosPhi = random() * 2 - 1;
      const sinPhi = Math.sqrt(1 - cosPhi * cosPhi);
      positions.set([radius * sinPhi * Math.cos(theta), radius * cosPhi * 0.6, radius * sinPhi * Math.sin(theta)],
        i * 3);
      colour.set(COLOURS[Math.floor(random() * COLOURS.length)]);
      colours.set([colour.r, colour.g, colour.b], i * 3);
      sizes[i] = 0.8 + random() * 2.2;
      phases[i] = random() * Math.PI * 2;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("colour", new THREE.BufferAttribute(colours, 3));
    geometry.setAttribute("size", new THREE.BufferAttribute(sizes, 1));
    geometry.setAttribute("phase", new THREE.BufferAttribute(phases, 1));
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, uniforms: { uTime: { value: 0 }, uPixelRatio: { value: 1 } },
    });
    this.object = new THREE.Points(geometry, this.material);
    this.object.frustumCulled = false;
  }

  // The points keep their size on screens with more pixels per inch.
  resize(width, height, ratio) {
    this.material.uniforms.uPixelRatio.value = ratio;
  }

  // Twinkle and turn very slowly.
  update(seconds) {
    this.material.uniforms.uTime.value = seconds;
    if (!this.still) this.object.rotation.y = seconds * 0.006;
  }

  // Free the points and their shader.
  dispose() {
    this.object.geometry.dispose();
    this.material.dispose();
  }
}

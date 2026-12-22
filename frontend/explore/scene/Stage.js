// The 3D stage of /explore: renderer, scene, camera and the glow (bloom) around bright points. Plain three.js, no
// React. Things on the stage are objects with update(seconds, delta) and dispose(), added with stage.add(thing).
//
//   const stage = new Stage(canvas); stage.add(new Starfield()); stage.start(); ... stage.dispose();
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";

export const BACKGROUND = 0x020617;
const BLOOM = { strength: 1.1, radius: 0.6, threshold: 0.1 };
const MAX_PIXEL_RATIO = 2;

export default class Stage {
  // Make the renderer on `canvas`, the scene, the camera and the bloom passes (nothing is drawn until start()).
  // `maxPixelRatio` caps the sharpness on high-density screens; `bloomScale` 0.5 works the glow out at half
  // resolution (phones and weak devices).
  constructor(canvas, { maxPixelRatio = MAX_PIXEL_RATIO, bloomScale = 1 } = {}) {
    this.canvas = canvas;
    this.maxPixelRatio = maxPixelRatio;
    this.bloomScale = bloomScale;
    this.things = [];
    this.timer = new THREE.Timer();

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.setClearColor(BACKGROUND, 1);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(BACKGROUND);
    this.scene.fog = new THREE.FogExp2(BACKGROUND, 0.0022);

    this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 2000);
    this.camera.position.set(0, 12, 120);
    this.camera.lookAt(0, 0, 0);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), BLOOM.strength, BLOOM.radius, BLOOM.threshold);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    this.frame = this.frame.bind(this);
    this.resize();
  }

  // Put a thing on the stage (it gets update() every frame and dispose() at the end).
  add(thing) {
    this.things.push(thing);
    if (thing.object) this.scene.add(thing.object);
    return thing;
  }

  // Fit the drawing to the canvas size on screen (call it when the window changes size).
  resize() {
    const width = this.canvas.clientWidth || window.innerWidth;
    const height = this.canvas.clientHeight || window.innerHeight;
    const ratio = Math.min(window.devicePixelRatio || 1, this.maxPixelRatio);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(width, height);
    if (this.bloomScale !== 1) {
      this.bloom.setSize(Math.round(width * ratio * this.bloomScale), Math.round(height * ratio * this.bloomScale));
    }
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    for (const thing of this.things) thing.resize?.(width, height, ratio);
  }

  // One frame: move every thing, then draw with bloom. `now` is the browser's frame time in milliseconds.
  frame(now) {
    this.timer.update(now);
    const delta = Math.min(this.timer.getDelta(), 0.1);       // a long pause (hidden tab) is not a big jump
    const seconds = this.timer.getElapsed();
    for (const thing of this.things) thing.update?.(seconds, delta, this);
    this.composer.render(delta);
  }

  // Start drawing every frame (the browser's animation loop).
  start() {
    if (this.running) return;
    this.running = true;
    this.timer.reset();
    this.renderer.setAnimationLoop(this.frame);
  }

  // Stop drawing (the last picture stays on the canvas).
  stop() {
    this.running = false;
    this.renderer.setAnimationLoop(null);
  }

  // Stop and free everything on the graphics card: geometries, materials, textures and render targets.
  dispose() {
    this.stop();
    this.timer.dispose();
    for (const thing of this.things) thing.dispose?.();
    this.scene.traverse((node) => {
      node.geometry?.dispose();
      const materials = Array.isArray(node.material) ? node.material : [node.material];
      for (const material of materials) {
        if (!material) continue;
        for (const value of Object.values(material)) if (value?.isTexture) value.dispose();
        material.dispose();
      }
    });
    this.things = [];
    this.scene.clear();
    this.bloom.dispose();
    this.composer.dispose();
    this.renderer.dispose();
  }
}

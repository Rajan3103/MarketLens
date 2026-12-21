// Flies the camera through the chapters. Every frame it reads the scroll progress from the chapter store (no React)
// and glides towards the blend of this chapter's and the next chapter's camera and target, damped so it never jumps.
// While Free Orbit is on (paused) it leaves the camera alone. When the chapter changes it also tells the creature
// which tentacle to light up (chapters 05-16).
import * as THREE from "three";

import { activeIndex, viewAt } from "../chapterMath.js";

const LAMBDA = 3.5;            // how quickly the camera catches up (bigger = quicker)

export default class CameraRig {
  // `store` gives getProgress(); `chapters` the camera/target per chapter; `connectome` the creature (or null).
  constructor(store, chapters, connectome = null) {
    this.store = store;
    this.chapters = chapters;
    this.connectome = connectome;
    this.position = null;
    this.target = new THREE.Vector3();
    this.index = -1;
    this.paused = false;        // true while Free Orbit has the camera
  }

  // Move the camera a little towards where the scroll says it should be, and keep the focus on the chapter's module.
  update(seconds, delta, stage) {
    const progress = this.store.getProgress();
    const view = viewAt(this.chapters, progress);
    const camera = stage.camera;
    if (this.paused) {
      // Free Orbit moves the camera; keep our target where it looks, so the way back starts from there.
    } else if (!this.position) {                       // the first frame: start in place, no flight from nowhere
      this.position = camera.position.set(...view.camera);
      this.target.set(...view.target);
    } else {
      const damp = THREE.MathUtils.damp;
      camera.position.set(...view.camera.map((v, i) => damp(camera.position.getComponent(i), v, LAMBDA, delta)));
      this.target.set(...view.target.map((v, i) => damp(this.target.getComponent(i), v, LAMBDA, delta)));
    }
    if (!this.paused) camera.lookAt(this.target);

    const index = activeIndex(progress, this.chapters.length);
    if (index !== this.index) {
      this.index = index;
      this.connectome?.setFocus(this.chapters[index].module ?? null);
    }
  }
}

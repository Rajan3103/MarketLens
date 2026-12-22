// Flies the camera through the chapters. Every frame it reads the scroll progress from the chapter store (no React)
// and glides towards the blend of this chapter's and the next chapter's camera and target, damped so it never jumps.
// While Free Orbit is on (paused) it leaves the camera alone. When the chapter changes it also tells the creature
// which tentacle to light up (chapters 05-16). setSpin(true) ("Rotate View" in chapter 20) turns the view slowly around
// its target; setSpin(false) glides back the short way. With `still` (reduced motion) there is no flight: the
// camera cuts straight to each chapter's view.
import * as THREE from "three";

import { activeIndex, viewAt } from "../chapterMath.js";
import { SPIN_SPEED, orbitAround, wrapAngle } from "./spin.js";

const LAMBDA = 3.5;            // how quickly the camera catches up (bigger = quicker)

export default class CameraRig {
  // `store` gives getProgress(); `chapters` the camera/target per chapter; `connectome` the creature (or null);
  // `still` true cuts instead of flying.
  constructor(store, chapters, connectome = null, { still = false } = {}) {
    this.store = store;
    this.still = still;
    this.chapters = chapters;
    this.connectome = connectome;
    this.position = null;
    this.target = new THREE.Vector3();
    this.index = -1;
    this.paused = false;        // true while Free Orbit has the camera
    this.spinning = false;      // true while "Rotate View" is on
    this.yaw = 0;               // how far the view is turned around its target (radians)
  }

  // Start or stop the slow turn around the target.
  setSpin(on) {
    this.spinning = Boolean(on);
    if (!this.spinning) this.yaw = wrapAngle(this.yaw);
  }

  // Move the camera a little towards where the scroll says it should be, and keep the focus on the chapter's module.
  update(seconds, delta, stage) {
    const progress = this.store.getProgress();
    const index = activeIndex(progress, this.chapters.length);
    // Reduced motion: the chapter's own view (no blend while scrolling); otherwise the blend of this and the next.
    const view = this.still ? { camera: this.chapters[index].camera, target: this.chapters[index].target }
      : viewAt(this.chapters, progress);
    const camera = stage.camera;
    this.yaw = this.spinning ? this.yaw + SPIN_SPEED * delta : THREE.MathUtils.damp(this.yaw, 0, LAMBDA, delta);
    if (this.yaw !== 0) view.camera = orbitAround(view.camera, view.target, this.yaw);
    if (this.paused) {
      // Free Orbit moves the camera; keep our target where it looks, so the way back starts from there.
    } else if (!this.position || this.still) {         // the first frame (or reduced motion): straight there, no flight
      this.position = camera.position.set(...view.camera);
      this.target.set(...view.target);
    } else {
      const damp = THREE.MathUtils.damp;
      camera.position.set(...view.camera.map((v, i) => damp(camera.position.getComponent(i), v, LAMBDA, delta)));
      this.target.set(...view.target.map((v, i) => damp(this.target.getComponent(i), v, LAMBDA, delta)));
    }
    if (!this.paused) camera.lookAt(this.target);

    if (index !== this.index) {
      this.index = index;
      this.connectome?.setFocus(this.chapters[index].module ?? null);
    }
  }
}

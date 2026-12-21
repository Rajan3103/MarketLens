// "Free Orbit": the visitor drags the creature around (OrbitControls with damping and zoom limits) while the chapter
// flight pauses. Turning it off hands the camera back to the CameraRig, which glides back to the chapter's view.
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

export default class FreeOrbit {
  // `stage` gives the camera and canvas; `rig` is the CameraRig to pause.
  constructor(stage, rig) {
    this.stage = stage;
    this.rig = rig;
    this.controls = null;
  }

  get on() {
    return this.controls !== null;
  }

  // Start orbiting around what the camera looks at now.
  enable() {
    if (this.controls) return;
    this.rig.paused = true;
    const controls = new OrbitControls(this.stage.camera, this.stage.canvas);
    controls.target.copy(this.rig.target);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minDistance = 15;
    controls.maxDistance = 420;
    controls.update();
    this.controls = controls;
  }

  // Stop orbiting; the chapter flight takes the camera back.
  disable() {
    if (!this.controls) return;
    this.controls.dispose();
    this.controls = null;
    this.rig.paused = false;
  }

  // The damping needs an update every frame.
  update() {
    this.controls?.update();
  }

  dispose() {
    this.disable();
  }
}

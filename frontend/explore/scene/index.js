// Everything the page needs from the 3D scene, in one module that app/explore loads with import(), so three.js is
// downloaded only on /explore.
import { chapters } from "../content.js";
import CameraRig from "./CameraRig";
import Connectome from "./Connectome";
import FreeOrbit from "./FreeOrbit";
import Nebula from "./Nebula";
import Stage from "./Stage";
import Starfield from "./Starfield";
import { qualityFor } from "./quality.js";

// Build the stage on `canvas` with the haze, the stars and the creature. With a chapter `store`, the camera flies
// through the chapters as the page scrolls; without one it stays at chapter 1's view.
// Returns the Stage (call start() and dispose()); the creature is stage.connectome, Free Orbit stage.freeOrbit, the
// camera rig stage.rig (setSpin for "Rotate View").
// `quality` (scene/quality.js) says how much to draw on this device; the default is the full scene with motion.
export function createScene(canvas, { store = null, quality = qualityFor({ width: 1440, cores: 8 }) } = {}) {
  const { maxPixelRatio, bloomScale, particleScale, still } = quality;
  const stage = new Stage(canvas, { maxPixelRatio, bloomScale });
  stage.quality = quality;
  stage.add(new Nebula());
  stage.add(new Starfield({ count: Math.round(4000 * particleScale), still }));
  stage.connectome = stage.add(new Connectome({ particleScale, still }));
  const first = chapters[0];
  stage.camera.position.set(...first.camera);
  stage.camera.lookAt(...first.target);
  if (store) {
    const rig = stage.add(new CameraRig(store, chapters, stage.connectome, { still }));
    stage.rig = rig;
    if (quality.orbit) stage.freeOrbit = stage.add(new FreeOrbit(stage, rig));   // no OrbitControls in lite mode
  }
  return stage;
}

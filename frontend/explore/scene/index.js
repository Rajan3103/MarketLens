// Everything the page needs from the 3D scene, in one module that app/explore loads with import(), so three.js is
// downloaded only on /explore.
import { chapters } from "../content.js";
import Connectome from "./Connectome";
import Nebula from "./Nebula";
import Stage from "./Stage";
import Starfield from "./Starfield";

// Build the stage on `canvas` with the haze, the stars and the creature, the camera at chapter 1's view.
// Returns the Stage (call start() and dispose()); the creature is stage.connectome.
export function createScene(canvas) {
  const stage = new Stage(canvas);
  stage.add(new Nebula());
  stage.add(new Starfield());
  stage.connectome = stage.add(new Connectome());
  const first = chapters[0];
  stage.camera.position.set(...first.camera);
  stage.camera.lookAt(...first.target);
  return stage;
}

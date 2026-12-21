// Everything the page needs from the 3D scene, in one module that app/explore loads with import(), so three.js is
// downloaded only on /explore.
import Nebula from "./Nebula";
import Stage from "./Stage";
import Starfield from "./Starfield";

// Build the stage on `canvas` with the stars and the haze; returns the Stage (call start() and dispose()).
export function createScene(canvas) {
  const stage = new Stage(canvas);
  stage.add(new Nebula());
  stage.add(new Starfield());
  return stage;
}

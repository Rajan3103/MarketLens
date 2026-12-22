// The math of "Rotate View" (chapter 20): turn the camera slowly around what it looks at. Plain numbers, no three.js,
// so it can be tested with node --test.

// Radians per second while spinning (one full turn in about 90 seconds).
export const SPIN_SPEED = (2 * Math.PI) / 90;

// The camera position `camera` ([x, y, z]) turned by `yaw` radians around the up axis through `target`.
export function orbitAround(camera, target, yaw) {
  const dx = camera[0] - target[0];
  const dz = camera[2] - target[2];
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  return [target[0] + dx * cos + dz * sin, camera[1], target[2] - dx * sin + dz * cos];
}

// An angle brought into -π .. π, so stopping the spin takes the short way back.
export function wrapAngle(a) {
  return a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
}

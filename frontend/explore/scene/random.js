// A seeded random number maker, so the 3D scene looks the same on every visit (Math.random would change it).
//
//   const random = seededRandom(7); random() -> 0.0 .. 1.0 (the same list of numbers every time for seed 7)

// Mulberry32: small and fast, good enough for placing points.
export default function seededRandom(seed = 1) {
  let a = seed >>> 0;
  return function random() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

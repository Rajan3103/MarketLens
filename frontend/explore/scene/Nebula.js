// The coloured haze behind everything on /explore: a few huge, very faint glows in violet, rose and cyan
// (sprites with a soft round gradient drawn once on a small canvas).
import * as THREE from "three";

// Where each glow sits, how big it is and how strong.
const GLOWS = [
  { colour: "#c084fc", position: [-40, 70, -320], scale: 620, opacity: 0.11 },
  { colour: "#f43f5e", position: [240, -40, -380], scale: 520, opacity: 0.06 },
  { colour: "#38bdf8", position: [-260, -90, -300], scale: 560, opacity: 0.08 },
  { colour: "#c084fc", position: [180, 120, -460], scale: 480, opacity: 0.05 },
];

// A white soft dot on a transparent square; each sprite tints it with its own colour.
function glowTexture(size = 256) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d");
  const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, "rgba(255,255,255,1)");
  gradient.addColorStop(0.35, "rgba(255,255,255,0.45)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export default class Nebula {
  // Make the glows (one shared texture).
  constructor() {
    this.texture = glowTexture();
    this.object = new THREE.Group();
    this.sprites = GLOWS.map(({ colour, position, scale, opacity }) => {
      const material = new THREE.SpriteMaterial({ map: this.texture, color: colour, opacity, transparent: true,
        depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
      const sprite = new THREE.Sprite(material);
      sprite.position.set(...position);
      sprite.scale.setScalar(scale);
      sprite.userData.baseOpacity = opacity;
      this.object.add(sprite);
      return sprite;
    });
  }

  // Breathe slowly, each glow at its own pace.
  update(seconds) {
    this.sprites.forEach((sprite, i) => {
      sprite.material.opacity = sprite.userData.baseOpacity * (0.85 + 0.15 * Math.sin(seconds * 0.15 + i * 1.7));
    });
  }

  // Free the texture and materials.
  dispose() {
    this.texture.dispose();
    for (const sprite of this.sprites) sprite.material.dispose();
  }
}

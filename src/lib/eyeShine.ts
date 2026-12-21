import { localShine } from "./shineMasks";
import { CanvasTexture, Vector2, type DataTexture, type ShaderMaterial } from "three";

// Original geometric approximations of Creator's toon-only highlight styles.
// One temporary stamp is shared by the expression masks of this model.
export function makeShine(style: number) {
  const local = localShine(style);
  if (local) return local;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  ctx.translate(32, 32);
  ctx.scale(32, 32);
  ctx.fillStyle = ctx.strokeStyle = "white";
  const dot = (x: number, y: number, radius: number) => {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, 2 * Math.PI);
    ctx.fill();
  };
  const star = (x: number, y: number, radius: number, inner: number, rotation = 0) => {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const angle = i * Math.PI / 5 + rotation;
      const r = i % 2 ? radius * inner : radius;
      ctx.lineTo(x + r * Math.sin(angle), y - r * Math.cos(angle));
    }
    ctx.fill();
  };
  const sparkle = (x: number, y: number, radius: number, curve: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(radius, radius);
    ctx.beginPath();
    ctx.moveTo(0, -1);
    ctx.quadraticCurveTo(curve, -curve, 1, 0);
    ctx.quadraticCurveTo(curve, curve, 0, 1);
    ctx.quadraticCurveTo(-curve, curve, -1, 0);
    ctx.quadraticCurveTo(-curve, -curve, 0, -1);
    ctx.fill();
    ctx.restore();
  };
  switch (style) {
    case 1: dot(0, 0, 0.375); break;
    case 2: dot(0, 0, 0.469); break;
    case 3: sparkle(-0.01, 0.022, 0.737, 0.075); break;
    case 4: star(-0.001, 0.045, 0.779, 0.389, -0.005); break;
    case 5: ctx.fill(new Path2D("M.01 -.6 L.6 -.01 .01 .58 -.58 -.01 Z")); break;
    case 6:
      star(0.09, -0.215, 0.483, 0.53, 0.137);
      dot(-0.508, 0.28, 0.135);
      dot(0.397, 0.51, 0.1);
      break;
    case 7:
      sparkle(0.286, -0.251, 0.51, 0.085);
      sparkle(-0.3, 0.392, 0.317, 0.119);
      break;
    case 8:
      ctx.roundRect(-0.406, -0.406, 0.812, 0.812, 0.213);
      ctx.fill();
      break;
    case 9:
      ctx.ellipse(-0.035, 0.282, 0.145, 0.501, 0, 0, 2 * Math.PI);
      ctx.fill();
      break;
    case 10: {
      ctx.translate(0.047, 0.026);
      const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 0.965);
      glow.addColorStop(0, "rgba(255,255,255,0.77)");
      glow.addColorStop(1, "transparent");
      ctx.fillStyle = glow;
      dot(0, 0, 1);
      break;
    }
    case 11:
      ctx.fill(new Path2D("M0 .397 C-.758 -.229 -.255 -.62 0 -.26 C.255 -.62 .758 -.229 0 .397"));
      break;
    case 12:
      ctx.translate(-0.015, -0.014);
      ctx.rotate(-Math.PI / 4);
      ctx.roundRect(-0.629, -0.202, 1.258, 0.404, 0.16);
      ctx.fill();
      break;
    case 13:
      ctx.lineWidth = 0.091;
      ctx.arc(-0.047, -0.015, 0.361, 0, 2 * Math.PI);
      ctx.stroke();
      break;
    case 14: ctx.fill(new Path2D("M-.47 0 L.285 -.44 V.44 Z")); break;
  }
  return new CanvasTexture(canvas);
}

// Locate the iris from the blue mask channel instead of hardcoding one
// position for every eye shape. Closed eyes and winks have no iris there.
export function irisCenter({ data, width, height }: DataTexture["image"]) {
  if (!data || data.length !== width * height * 4) return null;
  let x = 0, y = 0, weight = 0;
  for (let row = 0; row < height; row++) {
    for (let col = 0; col < width; col++) {
      const offset = (row * width + col) * 4;
      const w = data[offset + 2] * data[offset + 3];
      x += w * (col + 0.5);
      y += w * (row + 0.5);
      weight += w;
    }
  }
  return weight ? new Vector2(x / weight / width, y / weight / height) : null;
}

// Neutral highlight origins in hundredths of eye UV (OpenMii face-builder,
// drawMaskParam). Zero marks a shape without a highlight.
const origins = [
  6044, 7945, 6247, 6543, 6347, 7755, 6541, 5943, 7742, 6051,
  0, 7852, 6351, 0, 0, 6243, 7948, 6241, 7943, 6738,
  6647, 0, 6551, 0, 5946, 6844, 0, 6745, 6343, 6434,
  6643, 6544, 6443, 7136, 0, 6643, 6144, 6341, 6143, 6641,
  6449, 6546, 6244, 6141, 6239, 6637, 6643, 0, 6147, 6450,
  5743, 6251, 6240, 6443, 6248, 6045, 6139, 6751, 6344, 6546,
];

export function shineOrigin(type: number) {
  // The standard surprised expression uses texture 61 and the default anchor.
  if (type === 61) return new Vector2(0.64, 0.43);
  const pair = origins[type];
  return pair ? new Vector2(type === 18 ? 0.795 : Math.floor(pair / 100) / 100, (pair % 100) / 100) : null;
}

// Some expressions allocate a second texture with the same eye pixels.
// Compare the base level before treating a new object as a different shape.
export function sameEyeImage(a: DataTexture["image"], b: DataTexture["image"]) {
  if (a.width !== b.width || a.height !== b.height) return false;
  if (!a.data || !b.data || a.data.length !== b.data.length) return false;
  for (let i = 0; i < a.data.length; i++) {
    if (a.data[i] !== b.data[i]) return false;
  }
  return true;
}

export function applyShine(
  material: ShaderMaterial & { map?: DataTexture }, stamp: CanvasTexture, right: boolean, type?: number,
) {
  const map = material.map;
  if (!map || material.uniforms.shineStamp) return;
  const image = map.mipmaps?.[0] ?? map.image;
  if (!("data" in image)) return;
  const center = type === undefined ? irisCenter(image) : shineOrigin(type);
  if (!center) return;
  const uv = material.fragmentShader.includes("vTexcoord0") ? "vTexcoord0" : "v_texCoord";
  material.uniforms.shineStamp = { value: stamp };
  material.uniforms.shineOrigin = { value: center };
  material.uniforms.shineScale = { value: new Vector2(right ? -4 : 4, -4) };
  material.fragmentShader = `
    uniform sampler2D shineStamp;
    uniform vec2 shineOrigin, shineScale;
  ` + material.fragmentShader.replace(/gl_FragColor\s*=\s*[^;]+;/g, `
    $&
    gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1.0),
      texture2D(shineStamp, (${uv} - shineOrigin) * shineScale + 0.5).a *
      step(max(abs(${uv}.x - shineOrigin.x), abs(${uv}.y - shineOrigin.y)), 0.125));
  `);
}

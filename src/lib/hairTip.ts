import { Vector3, type ShaderMaterial } from "three";
import { creatorMaskColor } from "./creatorColor";
import type { MiiAccessories } from "./miiData";

// OpenMii's hair controls tilt a plane in head space. Interpolate the
// projection across triangles, then clamp per fragment to avoid seams.
export function applyHairTip(
  material: ShaderMaterial,
  tip: NonNullable<MiiAccessories["hairTip"]>,
  flipped: boolean,
  hat: boolean,
) {
  const direction = new Vector3(
    (4 - tip.x) * 0.5 * (flipped ? -1 : 1),
    0.7,
    [0, -0.5, -0.25, -0.1, 0, 0.1, 0.25, 0.5][tip.y],
  ).normalize().divideScalar(hat ? 39 : 45);

  // FFL.js uses different names for the base pigment in Wii U, Switch,
  // Miitomo and the two diffuse shaders. Keep lighting and highlights intact.
  const base = /uniform\s+(?:mediump\s+)?vec3\s+(u_const1|constColor1|uColor0|diffuse)\s*;/;
  const main = /void\s+main\s*\(\s*\)\s*\{/;
  if (!base.test(material.fragmentShader) || !main.test(material.vertexShader)) return;
  material.uniforms.tipAxis = { value: direction };
  material.uniforms.tipColor = { value: creatorMaskColor(tip.color) };
  material.vertexShader = material.vertexShader.replace(main, `
    uniform vec3 tipAxis;
    varying float tipHeight;
    void main() {
      tipHeight = dot(position, tipAxis);`);
  material.fragmentShader = material.fragmentShader.replace(base, `
    $&
    varying float tipHeight;
    uniform vec3 tipColor;
    vec3 hairGradient(vec3 root) {
      float t = clamp(tipHeight, 0.0, 1.0);
      vec3 mid = mix(0.5 * (root + tipColor), max(root, tipColor), 0.25);
      return t < 0.5 ? mix(tipColor, mid, 2.0 * t) : mix(mid, root, 2.0 * t - 1.0);
    }
    #define $1 hairGradient($1)
  `);
}

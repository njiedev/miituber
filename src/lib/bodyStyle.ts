import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type BodyStyle = "classic" | "city" | "plaza";

export function parseBodyStyle(value: string | null): BodyStyle {
  return value === "city" || value === "plaza" ? value : "classic";
}

type Ring = [height: number, radius: number];
type Skin = (height: number) => [bone: string, next?: string, blend?: number];

// Profiles are drawn in the standard rig's upright T-pose coordinates.
// Each GLB slot has its own quantization transform, even on the same rig.
function makeGeometry(mesh: THREE.SkinnedMesh, city: boolean, top: boolean, fitted: boolean) {
  const parts: THREE.BufferGeometry[] = [];
  const bones = new Map(mesh.skeleton.bones.map((joint, i) => [joint.name, i]));
  function bone(name: string) {
    const index = bones.get(name);
    if (index === undefined) throw new Error(`Missing body joint ${name}`);
    return index;
  }

  function sew(profile: Ring[], skin: Skin, depth = 1, x = 0, z = 0, arm = 0) {
    const part = new THREE.LatheGeometry(profile.map(([y, r]) => new THREE.Vector2(r, y)), 24);
    const indices = [];
    const weights = [];
    for (let i = 0; i < part.attributes.position.count; i++) {
      const [first, second = first, blend = 0] = skin(profile[i % profile.length][0]);
      indices.push(bone(first), bone(second), 0, 0);
      weights.push(1 - blend, blend, 0, 0);
    }
    part.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(indices, 4));
    part.setAttribute("skinWeight", new THREE.Float32BufferAttribute(weights, 4));
    part.scale(1, 1, depth);
    if (arm) part.rotateZ(-arm * Math.PI / 2);
    part.translate(x, arm ? 10.3 : 0, z);
    parts.push(part);
  }

  const waist = fitted ? 1.34 : 1.53;
  const torso: Skin = y => ["hip", "chest", THREE.MathUtils.smoothstep(y, 6, 8)];
  if (top) {
    sew(city
      ? [[6,0],[6,1.5],[6.1,1.66],[6.45,1.66],[6.55,1.79],[6.9,1.84],
         [8,waist + .18],[9.6,1.77],[10.1,1.68],[10.5,1.4],[10.8,.85],[11.1,.68],[11.1,0]]
      : [[fitted ? 4.6 : 5.2,0],[fitted ? 4.6 : 5.2,2.02],[5.35,2.1],
         [5.6,2.05],[7.8,waist],[9.9,1.42],[10.4,1.26],[10.9,.67],[11,0]],
      torso, .78);
  } else {
    // Contrast details share the trousers' shader and follow the shirt.
    if (city) {
      const buttons: Ring[] = [[6.9, 1.84], [8, waist + .18], [9.1, THREE.MathUtils.lerp(waist + .18, 1.77, .6875)]];
      for (const [y, radius] of buttons) {
        sew([[y-.16,0],[y-.12,.12],[y,.17],[y+.12,.12],[y+.16,0]], torso, .65, 0, radius * .78);
      }
    } else {
      sew([[5.35,2.08],[5.36,2.12],[5.55,2.09],[5.56,2.04]], () => ["hip"], .78);
    }
    sew([[5.05,0],[5.2,1.1],[5.55,1.43],[6.3,1.49],[6.7,1.34],[6.7,0]], () => ["hip"], .79);
  }

  for (const side of [-1, 1]) {
    const s = side > 0 ? "l" : "r";
    if (top) {
      const sleeve: Skin = x => [`arm_${s}1`, `arm_${s}2`, THREE.MathUtils.smoothstep(x, 3, 4.2)];
      sew(city
        ? [[.6,0],[.75,.45],[1.2,.75],[1.7,.79],[3,.68],[3.6,.66],[4.2,.68],
           [5.35,.73],[5.5,.59],[5.85,.57],[5.9,0]]
        : [[.74,0],[1.2,.52],[1.7,.5],[3,.41],[3.6,.4],[4.2,.41],[5.8,.46],[5.9,0]],
        sleeve, 1, 0, 0, side);
      sew([[5.55,0],[5.7,.47],[6,.63],[6.4,.66],[6.75,.52],[6.95,.28],[7,0]],
        () => [`wrist_${s}`], .94, 0, 0, side);
    } else {
      const leg: Skin = y => [`foot_${s}2`, `foot_${s}1`, THREE.MathUtils.smoothstep(y, 2.6, 3.8)];
      sew(city
        ? [[.52,0],[.72,.54],[1,.55],[1.5,.56],[2.6,.62],[3.2,.64],[3.8,.68],[5.4,.76],[5.7,.7],[6,0]]
        : [[.7,0],[1,.36],[2.6,.39],[3.2,.4],[3.8,.42],[5.4,.48],[6,0]],
        leg, 1, side * .8);
      sew([[0,0],[0,.67],[.1,.75],[.32,.75],[.6,.7],[.83,.57],[1,.32],[1,0]],
        () => [`ankle_${s}`], city ? 1.58 : 1.84, side * .8, .43);
    }
  }

  const geometry = mergeGeometries(parts);
  geometry.applyMatrix4(mesh.skeleton.boneInverses[bone("all_root")].clone().invert());
  geometry.userData = { ...mesh.geometry.userData };
  return geometry;
}

/** Capture slots before attaching the head. Keep the mixer, bind matrices,
 * shader materials and bone objects alive across wardrobe changes. */
export function createBodyWardrobe(model: THREE.Object3D, fitted: boolean) {
  const slots: THREE.SkinnedMesh[] = [];
  model.traverse(node => {
    if (node instanceof THREE.SkinnedMesh) slots.push(node);
  });
  const classic = slots.map(mesh => mesh.geometry);
  let current: BodyStyle = "classic";
  return (style: BodyStyle) => {
    if (current === style) return;
    if (slots.length !== 2) throw new Error("Expected shirt and trousers");
    const next = style === "classic" ? classic : slots.map((mesh, i) =>
      makeGeometry(mesh, style === "city", i === 0, fitted));
    slots.forEach((mesh, i) => {
      if (mesh.geometry !== classic[i]) mesh.geometry.dispose();
      mesh.geometry = next[i];
      mesh.computeBoundingBox();
      mesh.computeBoundingSphere();
    });
    current = style;
  };
}

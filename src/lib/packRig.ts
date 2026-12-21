import { garments } from "./wardrobe";
import * as THREE from "three";
import type { PackStyle } from "./bodyPack";

type Scale = THREE.Vector3Like;
const rootLift = { miitomo: .6, wii: 10, wiiu: 1, switch: 6.8, streetpass: 0 };

function jointScale(name: string, style: PackStyle, {x, y, z}: Scale) {
  const v = new THREE.Vector3(1, 1, 1);
  if (name === "head") return style === "miitomo" ? v.set(Math.max(1,y), x, x) : v.set(x, Math.max(1,y), x);
  if (/^(chest|chest_2|hip|foot_[lr][12]|body_scaleps|mii_bodypg|bodyps)$/.test(name)) return v.set(x,y,z);
  if (/^(arm_|elbow_|spine_|leg_|skirt_|waist)/.test(name)) return v.set(y,x,z);
  if (/^(wrist_|dummy_wrist_|shoulder_|ankle_|knee_|hand[lr]pg)/.test(name)) return v.setScalar(x);
  return v;
}

// Scale the joint's translation in its parent's frame, but cancel inherited
// stretch before rotation. Recompose each frame so clip and tracker writes
// remain effective even for nonuniform builds.
export function scalePackRig(model: THREE.Object3D, style: PackStyle, scale: Scale) {
  const translation = new THREE.Vector3(scale.y, scale.y, scale.x);
  const bones = model.getObjectsByProperty("type", "Bone");
  for (const bone of bones) {
    const name = bone.name.toLowerCase();
    const own = jointScale(name, style, scale);
    const parent = jointScale(bone.parent?.name.toLowerCase() ?? "", style, scale);
    const inverse = new THREE.Matrix4().makeScale(1/parent.x, 1/parent.y, 1/parent.z);
    const offset = new THREE.Vector3();
    bone.updateMatrix = function () {
      offset.copy(this.position).multiply(parent);
      if (name === "skl_root") {
        offset.multiply(translation);
        offset.y += (scale.x - scale.y) * rootLift[style];
      }
      this.matrix.compose(offset, this.quaternion, this.scale).scale(own).premultiply(inverse);
      this.matrixWorldNeedsUpdate = true;
    };
  }
  model.updateMatrixWorld(true);
}

export function attachPackHead(model: THREE.Object3D, pivot: THREE.Group, style: PackStyle) {
  const bone = model.getObjectByName("Head") ?? model.getObjectByName("head")!;
  const local = new THREE.Matrix4();
  const rotation = new THREE.Quaternion();
  const stretch = new THREE.Vector3();
  const offset = new THREE.Vector3();
  const lift = (style === "miitomo" ? .05 : .1) / 7;
  bone.add(pivot);
  pivot.scale.setScalar(1/7);
  pivot.updateMatrix = function () {
    // Extract the rotation in model space. Normalizing columns alone leaves
    // shear from the pack's non-unit animation keys in the head transform.
    local.copy(model.matrixWorld).invert().multiply(bone.matrixWorld);
    local.decompose(offset, rotation, stretch);
    offset.y += lift;
    this.quaternion.copy(rotation);
    if (style === "miitomo") this.rotation.z -= Math.PI/2;
    this.matrix.compose(offset, this.quaternion, this.scale).premultiply(local.invert());
    this.matrixWorldNeedsUpdate = true;
  };
}

type Role = "shirt" | "skin" | "pants" | "shoes";
export function garmentNames(female: boolean, outfit?: number, variant?: number) {
  return garments(female, outfit, variant).map(part => part.name);
}

// Preserve the imported triangles, UVs and bind matrices. The packed GLBs
// combine multiple dye regions into a single indexed primitive.
export function preparePackMeshes(model: THREE.Object3D, style: PackStyle, female: boolean, outfit: number | undefined,
  colors: Record<Role, THREE.Color>, neutralShirt: boolean, maps: Map<string, THREE.Texture> = new Map(), ffl = true, variant?: number) {
  const garments = style === "miitomo" ? garmentNames(female, outfit, variant) : [];
  const prefix = female ? "f" : "m";
  const keep = garments.length ? garments.map(n => "clothes_" + prefix + "_" + n) : ["body_" + prefix, "legs_" + prefix];
  for (const obj of model.getObjectsByProperty("type", "SkinnedMesh")) {
    const mesh = obj as THREE.SkinnedMesh;
    if (!keep.includes(mesh.name)) {
      mesh.removeFromParent();
      continue;
    }
    const geo = mesh.geometry;
    const map = maps.get(mesh.name);
    if (map) {
      mesh.geometry = geo.clone();
      mesh.geometry.userData = ffl ? { modulateMode: 1, modulateType: neutralShirt ? 10 : 9 } : {};
      mesh.material = new THREE.MeshBasicMaterial({ map, side: outfit === 52 ? THREE.DoubleSide : THREE.FrontSide });
      continue;
    }
    const { position, uv, skinIndex } = geo.attributes;
    const index = geo.index!;
    const lower = /^legs_|(?:Pants(?:[BCD]|Alt)?|Shorts|SkirtLong)$/.test(mesh.name);
    const groups = new Map<Role, number[]>();
    for (let i = 0; i < index.count; i += 3) {
      const ids = [index.getX(i), index.getX(i+1), index.getX(i+2)];
      let role: Role = lower ? "pants" : "shirt";
      if (style === "miitomo") {
        if (ids.every(j => Math.abs(position.getX(j)) > .81 && mesh.skeleton.bones[skinIndex.getX(j)].name.startsWith("Wrist_"))) role = "skin";
        if (ids.every(j => mesh.skeleton.bones[skinIndex.getX(j)].name.startsWith("Ankle_"))) {
          const shoe = mesh.name.endsWith("_Pants") ? uv.getY(ids[0]) > .67 :
            mesh.name.endsWith("_PantsC") ? uv.getY(ids[0]) < .42 : position.getY(ids[0]) < -.71;
          if (shoe) role = "shoes";
        }
      }
      if (!groups.has(role)) groups.set(role, []);
      groups.get(role)!.push(...ids);
    }
    for (const [role, indices] of groups) {
      const part = mesh.clone(false);
      part.geometry = geo.clone();
      part.geometry.setIndex(indices);
      part.material = new THREE.MeshBasicMaterial({ color: colors[role] });
      part.geometry.userData = ffl ? {
        modulateMode: 0, modulateType: role === "skin" ? 3 : role === "shirt" && !neutralShirt ? 9 : 10,
      } : {};
      part.name = mesh.name + "-" + role;
      mesh.parent!.add(part);
    }
    mesh.removeFromParent();
  }
}

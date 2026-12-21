import * as THREE from "three";
import { createBodyModelLoader, loadBodyTemplates, type BodyStyle } from "./bodyModel";
import { COMMON_COLORS, FAVORITE_COLORS, type Rgb } from "./miicPalette";
import { ACCE_CATALOG, ACCE_TERTIARY_DEFAULT, ACCE_WHITE_SECONDARY } from "./miicCatalog";
import type { AcceChoice, ItemColor, MiiAccessories } from "./miiData";

const ACCESSORY_ROOT_NAME = "miituber-body-accessory";
export function acceUrl(id: number): string {
  return `/accessories/acce/acce_${String(id).padStart(2, "0")}.glb`;
}

function primaryColor(choice: ItemColor, miiFavorite: number): Rgb {
  if (choice?.kind === "common") return COMMON_COLORS[choice.index];
  if (choice?.kind === "favorite") return FAVORITE_COLORS[choice.index];
  return FAVORITE_COLORS[miiFavorite] ?? FAVORITE_COLORS[0];
}

/** Mii Creator's default secondary/tertiary: the primary 0.15 darker/lighter in HSL. */
export function shade(rgb: Rgb, lightness: number): Rgb {
  const color = new THREE.Color(rgb[0], rgb[1], rgb[2]);
  const hsl = { h: 0, s: 0, l: 0 };
  color.getHSL(hsl, THREE.LinearSRGBColorSpace);
  color.setHSL(hsl.h, hsl.s, THREE.MathUtils.clamp(hsl.l + lightness, 0, 1), THREE.LinearSRGBColorSpace);
  return [color.r, color.g, color.b];
}

const WHITE: Rgb = [1, 1, 1];

export function acceColors(acce: AcceChoice, miiFavorite: number): [Rgb, Rgb, Rgb] {
  const primary = primaryColor(acce.primary, miiFavorite);
  const secondary =
    acce.secondary !== null
      ? COMMON_COLORS[acce.secondary]
      : ACCE_WHITE_SECONDARY.has(acce.id)
        ? WHITE
        : shade(primary, -0.15);
  const tertiary =
    acce.tertiary !== null
      ? COMMON_COLORS[acce.tertiary]
      : (ACCE_TERTIARY_DEFAULT[acce.id] ?? shade(primary, 0.15));
  return [primary, secondary, tertiary];
}

// ---------------------------------------------------------------------------
// Materials

/** Lambert material whose map is read as an RGB color mask. */
function maskMaterial(
  source: THREE.Material,
  colors: readonly [Rgb, Rgb, Rgb],
  slots: number,
  doubleSided: boolean,
): THREE.MeshLambertMaterial {
  const map = (source as THREE.MeshStandardMaterial).map ?? null;
  if (map) {
    // The mask holds weights, not colors: sample it without sRGB decoding.
    map.colorSpace = THREE.NoColorSpace;
    map.needsUpdate = true;
  }
  const material = new THREE.MeshLambertMaterial({
    map,
    side: doubleSided ? THREE.DoubleSide : source.side,
  });
  const uniforms = {
    maskColor0: { value: new THREE.Color(...colors[0]) },
    maskColor1: { value: new THREE.Color(...(slots > 1 ? colors[1] : ([0, 0, 0] as const))) },
    maskColor2: { value: new THREE.Color(...(slots > 1 ? colors[2] : ([0, 0, 0] as const))) },
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "void main() {",
        "uniform vec3 maskColor0;\nuniform vec3 maskColor1;\nuniform vec3 maskColor2;\nvoid main() {",
      )
      .replace(
        "#include <map_fragment>",
        [
          "#ifdef USE_MAP",
          "  vec4 maskTexel = texture2D( map, vMapUv );",
          "  diffuseColor.rgb = maskTexel.r * maskColor0 + maskTexel.g * maskColor1 + maskTexel.b * maskColor2;",
          "#else",
          "  diffuseColor.rgb = maskColor0;",
          "#endif",
        ].join("\n"),
      );
  };
  material.customProgramCacheKey = () => `mii-mask-${slots}`;
  source.dispose();
  return material;
}

function applyMask(
  root: THREE.Object3D,
  colors: readonly [Rgb, Rgb, Rgb],
  slots: number,
  doubleSided: boolean,
) {
  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.material = maskMaterial(mesh.material as THREE.Material, colors, slots, doubleSided);
    mesh.frustumCulled = false;
  });
}

async function loadScene(url: string): Promise<THREE.Group | null> {
  try {
    return (await createBodyModelLoader().loadAsync(url)).scene;
  } catch (error) {
    console.warn("[MiiTuber] accessory load failed", { url, error });
    return null;
  }
}

// The rebuilt items are in the original rig's local bone frames. The
// optional rigs keep their own poses, bone axes and scaling. Convert once
// in the unanimated bind frame, then let the target bone drive the item.
const aliases: Record<string, string> = {
  chest: "Spine_2", hip: "Waist", arm_l2: "Arm_2_L", arm_r2: "Arm_2_R", wrist_l: "Wrist_L", wrist_r: "Wrist_R",
};
const detached: Record<string, string> = {
  chest: "bodyPs", hip: "bodyPs", arm_l2: "handLPs", arm_r2: "handRPs", wrist_l: "handLPs", wrist_r: "handRPs",
};

function relativeBone(template: THREE.Object3D, name: string, anchor?: string) {
  const joint = template.getObjectByName(name)!;
  const frame = joint.matrixWorld.clone();
  if (anchor) {
    const target = template.getObjectByName(anchor);
    if (target) {
      const p = new THREE.Vector3().setFromMatrixPosition(joint.matrixWorld);
      p.sub(new THREE.Vector3().setFromMatrixPosition(target.matrixWorld));
      return frame.setPosition(p);
    }
  }
  return frame.setPosition(0, 0, 0);
}

export async function attachBodyAccessory(
  body: THREE.Object3D,
  miiFavorite: number,
  accessories: MiiAccessories | null | undefined,
  style: BodyStyle,
  template: THREE.Object3D,
  gender: 0 | 1,
): Promise<void> {
  const acce = accessories?.acce;
  if (!acce || !ACCE_CATALOG[acce.id]) return;
  const scene = await loadScene(acceUrl(acce.id));
  if (!scene) return;

  applyMask(scene, acceColors(acce, miiFavorite), 3, false);
  const stock = style === "stock" || style === "rounded";
  const source = stock ? null : (await loadBodyTemplates())[gender].scene;
  source?.updateMatrixWorld(true);
  template.updateMatrixWorld(true);
  for (const part of [...scene.children]) {
    const key = part.name;
    const boneName = style === "miitomo" ? aliases[key] : style === "streetpass" ? detached[key] : key;
    const skeleton = skeletonWithBone(body, boneName);
    const bone = skeleton?.bones.find((b) => b.name === boneName) ?? body.getObjectByName(boneName);
    if (!bone) {
      console.warn("[MiiTuber] accessory bone missing", { bone: boneName });
      continue;
    }
    part.name = ACCESSORY_ROOT_NAME + ":" + key;
    if (source) {
      const neck = key === "chest" || (key === "hip" && style === "streetpass");
      const from = relativeBone(source, key, neck ? "head" : undefined);
      const to = relativeBone(template, boneName, neck ?
        (style === "miitomo" || style === "streetpass" ? "Head" : "head") : undefined);
      const transform = to.invert().multiply(from);
      part.applyMatrix4(transform);
    }
    bone.add(part);
    if (!skeleton || !stock) continue;
    const scaled = skeleton as THREE.Skeleton & {
      attach?: (obj: THREE.Object3D, bone: string, useBoneScale?: boolean) => void;
    };
    scaled.attach?.(part, boneName, true);
  }
}

function skeletonWithBone(root: THREE.Object3D, boneName: string): THREE.Skeleton | null {
  let found: THREE.Skeleton | null = null;
  root.traverse((child) => {
    const mesh = child as THREE.SkinnedMesh;
    if (found || !mesh.isSkinnedMesh) return;
    if (mesh.skeleton.bones.some((b) => b.name === boneName)) found = mesh.skeleton;
  });
  return found;
}

/** True for the root of an attached body accessory part. */
export function isBodyAccessoryPart(object: THREE.Object3D): boolean {
  return object.name.startsWith(`${ACCESSORY_ROOT_NAME}:`);
}

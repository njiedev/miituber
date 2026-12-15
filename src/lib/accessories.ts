import * as THREE from "three";
import { creatorColor } from "./creatorColor";
import type { CharModel } from "ffl.js";
import { createBodyModelLoader } from "./bodyModel";
import type { MiiAccessories } from "./miiData";

/**
 * Mii Creator custom hats, rebuilt as MiiTuber's own models
 * (assets-src/accessories/build_hats.py -> public/accessories/hat_N.glb).
 *
 * Each GLB is authored in FFL head-model units with its origin at the hat
 * anchor, so it is parented to the head and offset by the head's
 * `partsTransform.hatTranslate`, the same anchor FFL uses for hat hair.
 */
export type HatFit =
  /** A hat: the head is built with FFL's flattened hat hair. */
  | "hat"
  /** Clip-on (ears, bows): normal hair stays. */
  | "head"
  /** Covers the whole head (hijab): hair is dropped entirely. */
  | "bald";

export type HatInfo = { name: string; fit: HatFit };

/** Indexed by Mii Creator hat ID (1-9). */
export const HATS: Readonly<Record<number, HatInfo>> = {
  1: { name: "Cap", fit: "hat" },
  2: { name: "Beanie", fit: "hat" },
  3: { name: "Top Hat", fit: "hat" },
  4: { name: "Ribbon", fit: "head" },
  5: { name: "Bow", fit: "head" },
  6: { name: "Cat Ears", fit: "head" },
  7: { name: "Straw Hat", fit: "hat" },
  8: { name: "Hijab", fit: "bald" },
  9: { name: "Bike Helmet", fit: "hat" },
};

export function hatUrl(hatType: number): string {
  return `/accessories/hat_${hatType}.glb`;
}

/** FFLModelFlag bits the head needs for these accessories (0 = default). */
export function modelFlagForAccessories(
  accessories: MiiAccessories | null | undefined,
  flags: { NORMAL: number; HAT: number; FACE_ONLY: number },
): number {
  const hat = accessories ? HATS[accessories.hatType] : undefined;
  switch (hat?.fit) {
    case "hat":
      return flags.HAT;
    case "bald":
      return flags.FACE_ONLY;
    default:
      return flags.NORMAL;
  }
}

/** Name of the group added under `charModel.meshes`. */
export const ACCESSORY_ROOT_NAME = "mii-accessories";

/**
 * Load and attach the accessories onto a built head. The hat is tinted by its
 * own color or the Mii's favorite color (the GLB's base color is grayscale).
 * A failed load is logged and skipped so the Mii still renders.
 */
export async function attachAccessories(
  charModel: CharModel,
  accessories: MiiAccessories | null | undefined,
): Promise<void> {
  if (!accessories || !HATS[accessories.hatType]) return;

  let gltfScene: THREE.Group;
  try {
    gltfScene = (await createBodyModelLoader().loadAsync(hatUrl(accessories.hatType)))
      .scene;
  } catch (error) {
    console.warn("[MiiTuber] accessory load failed", { accessories, error });
    return;
  }

  const tint = accessories.hatCommonColor === undefined
    ? favoriteColorOf(charModel, accessories.hatColor)
    : creatorColor(accessories.hatCommonColor);
  const root = new THREE.Group();
  root.name = ACCESSORY_ROOT_NAME;
  root.position.copy(charModel.partsTransform.hatTranslate);

  gltfScene.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;
    const source = mesh.material as THREE.MeshStandardMaterial;
    const material = new THREE.MeshLambertMaterial({
      color: tint,
      map: source.map ?? null,
      vertexColors: Boolean(mesh.geometry.getAttribute("color")),
      side: source.side,
    });
    source.dispose();
    mesh.material = material;
  });
  root.add(gltfScene);
  charModel.meshes.add(root);
}

/**
 * FFL's favorite color for `index`, or the Mii's own favorite color when
 * `index` is null. Uses the same FFL call CharModel uses for its own color.
 */
function favoriteColorOf(charModel: CharModel, index: number | null): THREE.Color {
  if (index === null) return charModel.favoriteColor.clone();
  const internal = charModel as unknown as {
    _module: {
      _malloc(size: number): number;
      _free(ptr: number): void;
      _FFLGetFavoriteColor(out: number, index: number): void;
      HEAPF32: Float32Array;
    };
  };
  const mod = internal._module;
  const ptr = mod._malloc(16); // FFLColor: 4 floats
  try {
    mod._FFLGetFavoriteColor(ptr, index);
    return new THREE.Color().fromArray(mod.HEAPF32, ptr / 4);
  } finally {
    mod._free(ptr);
  }
}

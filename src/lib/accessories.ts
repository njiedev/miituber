import { HAT_CATALOG } from "./miicCatalog";
import { hatPlacement, localHat } from "./hatPack";
import type { ShadingMaterials } from "./shadingStyle";
import * as THREE from "three";
import { applyHairTip } from "./hairTip";
import { layeredHat } from "./miiData";
import { creatorColor, creatorMaskColor } from "./creatorColor";
import type { CharModel } from "ffl.js";
import { createBodyModelLoader } from "./bodyModel";
import type { MiiAccessories } from "./miiData";

/**
 * Mii Creator custom hats, rebuilt as MiiTuber's own models
 * (assets-src/accessories/build_hats.py -> public/accessories/hat_N.glb).
 *
 * Each GLB is authored in head units. Legacy hats and most modern hats
 * use the FFL hat anchor. Modern ribbons and bows use the head origin.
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

// Internal, one-based slots. Without a model, keep the original hairstyle.
const fitted = new Set([12, 13, 14, 18, 21, 23, 24, 26, 28, 29, 30, 31, 32, 33,
  36, 37, 38, 40, 42, 46, 48, 49, 50, 52, 53]);
const aboveHair = new Set([10, 11, 16, 17, 20, 22]);
const smoothMasks = new Set([23, 26, 28, 29, 41, 45, 46, 49, 50, 53]);

export function hatInfo(item: MiiAccessories) {
  if (item.modernCreator && item.hatType === 8) return { name: "Pot", fit: "hat" } as const;
  if (item.modernCreator && item.hatType > 9 && HAT_CATALOG[item.hatType - 1] && !localHat(item.hatType)) {
    const entry = HAT_CATALOG[item.hatType - 1];
    return { name: entry.label, fit: entry.head === "hat" ? "hat" : "head" } as HatInfo;
  }
  if (item.modernCreator && localHat(item.hatType) && item.hatType > 9) {
    return { name: `Creator ${item.hatType}`, fit: fitted.has(item.hatType) ? "hat" : "head" } as HatInfo;
  }
  return HATS[item.hatType];
}

export function hatUrl(hatType: number): string {
  return `/accessories/hat_${hatType}.glb`;
}

/** FFLModelFlag bits the head needs for these accessories (0 = default). */
export function modelFlagForAccessories(
  accessories: MiiAccessories | null | undefined,
  flags: { NORMAL: number; HAT: number; FACE_ONLY: number },
): number {
  const hat = accessories ? hatInfo(accessories) : undefined;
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

// An inverted saucepan in head units. The open rim sits around the hair.
function makePot() {
  const pot = new THREE.Group();
  const shell = new THREE.LatheGeometry([
    new THREE.Vector2(32, 36), new THREE.Vector2(32, 62),
    new THREE.Vector2(31, 67), new THREE.Vector2(28, 70),
    new THREE.Vector2(22, 72), new THREE.Vector2(0, 73),
  ], 48);
  const handle = new THREE.CapsuleGeometry(2.5, 29, 6, 16);
  handle.rotateZ(Math.PI / 2);
  handle.translate(-47, 41, -5);
  pot.rotation.x = -0.21;
  pot.position.set(0, 1, 5);
  const grip = new THREE.Mesh(handle);
  grip.name = "pot-handle";
  pot.add(new THREE.Mesh(shell), grip);
  return pot;
}

export function hatTint(charModel: CharModel, item: MiiAccessories, nativeWiiU = false) {
  if (item.hatCommonColor !== undefined) return creatorColor(item.hatCommonColor);
  // Blue differs even after rounding the installed FFL favorites to bytes.
  if (item.modernCreator && (item.hatColor ?? charModel.charInfo.favoriteColor) === 5) {
    return new THREE.Color(10 / 255, 72 / 255, 188 / 255);
  }
  const tint = favoriteColorOf(charModel, item.hatColor);
  if (nativeWiiU && item.modernCreator) {
    // FFL rounds favorites to three decimals. Restore the display RGB bytes
    // before deriving secondary and tertiary colors.
    tint.setRGB(Math.round(tint.r * 255) / 255, Math.round(tint.g * 255) / 255, Math.round(tint.b * 255) / 255);
  }
  return tint;
}

export function bandTint(primary: THREE.Color, index?: number) {
  return index === undefined ? primary.clone().offsetHSL(0, 0, -0.15) : creatorColor(index);
}

// Convert our grayscale ribbon swatches to independent mask channels.
function ribbonMask(map: THREE.Texture, top: boolean) {
  const canvas = document.createElement("canvas");
  const image = map.image as HTMLImageElement;
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(image, 0, 0);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = pixels.data;
  for (let i = 0; i < data.length; i += 4) {
    const shade = data[i];
    data[i + 1] = data[i + 2] = 0;
    if (shade > 92) continue;
    data[i] = 0;
    data[i + 1] = 255 * shade / (top ? 92 : 35);
  }
  ctx.putImageData(pixels, 0, 0);
  const mask = new THREE.CanvasTexture(canvas);
  mask.flipY = false;
  map.dispose();
  return mask;
}

export async function attachAccessories(
  charModel: CharModel,
  accessories: MiiAccessories | null | undefined,
  materials: ShadingMaterials,
  nativeWiiU = false,
): Promise<void> {
  if (!accessories || !hatInfo(accessories)) return;
  const { hatType, modernCreator } = accessories;
  const local = modernCreator && localHat(hatType);
  const rebuilt = modernCreator && !local && HAT_CATALOG[hatType - 1];
  let gltfScene: THREE.Group;
  try {
    if (local) gltfScene = (await createBodyModelLoader().parseAsync(local.slice(0), "")).scene;
    else if (rebuilt) gltfScene = (await createBodyModelLoader().loadAsync(
      "/accessories/hats/hat_" + String(hatType - 1).padStart(2, "0") + ".glb")).scene;
    else if (modernCreator && hatType === 8) gltfScene = makePot();
    else gltfScene = (await createBodyModelLoader().loadAsync(hatUrl(hatType))).scene;
  } catch (error) {
    console.warn("[MiiTuber] accessory load failed", { accessories, error });
    return;
  }

  const tint = hatTint(charModel, accessories, nativeWiiU);
  const root = new THREE.Group();
  root.name = ACCESSORY_ROOT_NAME;
  if (!modernCreator || (hatType !== 4 && hatType !== 5)) {
    root.position.copy(charModel.partsTransform.hatTranslate);
  }
  if (modernCreator && aboveHair.has(hatType)) {
    root.position.y += charModel.partsTransform.headTopTranslate.y;
  }
  if (accessories.mirrorHat) root.scale.x = -1;

  const HatMaterial = modernCreator && (materials.toon?.ToonHead ??
    (await import("ffl.js/materials/FFLShaderMaterial.js")).default);
  gltfScene.traverse(child => {
    if (!(child instanceof THREE.Mesh)) return;
    const source = child.material as THREE.MeshStandardMaterial;
    if (HatMaterial) {
      const hair = charModel.charInfo.hairType;
      const pose = hatType === 51 && hatPlacement(hair);
      if (pose) {
        child.position.fromArray(pose.t);
        child.scale.fromArray(pose.s);
        const [x, y, z] = pose.r.map(THREE.MathUtils.degToRad);
        child.rotation.set(x, y, z);
      }
      const hairPiece = child.name === "HairColor";
      const layered = layeredHat(hatType);
      let map = source.map;
      if (map && !hairPiece) {
        if (layered && !local && !rebuilt) map = ribbonMask(map, hatType === 3);
        map.generateMipmaps = false;
        map.wrapS = map.wrapT = [18, 33, 53].includes(hatType)
          ? THREE.RepeatWrapping : THREE.MirroredRepeatWrapping;
        map.magFilter = map.minFilter = layered && !smoothMasks.has(hatType) ? THREE.NearestFilter : THREE.LinearFilter;
      }
      // Toon captures the part at construction, including on hair inserts.
      const material = new HatMaterial({
        modulateType: hairPiece ? (hair === 30 ? 0 : 4) : 5,
        modulateMode: hairPiece ? 0 : layered ? 2 : map ? 5 : 0,
        color: hairPiece
          ? hair === 30 ? charModel.facelineColor : creatorMaskColor(accessories.hatHairColor ?? 8)
          : child.name === "pot-handle" ? tint.clone().multiplyScalar(0.2) : tint,
        map, opacity: 1,
      });
      if (hairPiece) {
        material.visible = !(hatType === 52 && hair === 30);
        if (accessories.hairTip) applyHairTip(material, accessories.hairTip, Boolean(accessories.mirrorHat), true);
      } else if (layered) {
        material.colorG = accessories.hatBand === undefined && [26, 30, 51, 53].includes(hatType)
          ? new THREE.Color(1, 1, 1) : bandTint(tint, accessories.hatBand);
        material.colorB = accessories.hatTrim !== undefined ? creatorColor(accessories.hatTrim)
          : hatType === 53 ? new THREE.Color(0.33, 0.21, 0) : tint.clone().offsetHSL(0, 0, 0.15);
      }
      if (hatType === 8 && !local) material.side = THREE.DoubleSide;
      child.material = material;
    } else {
      child.material = new THREE.MeshLambertMaterial({
        color: tint, map: source.map ?? null,
        vertexColors: Boolean(child.geometry.getAttribute("color")),
        side: source.side,
      });
    }
    source.dispose();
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

import { createGhostHead } from "./creatorGhost";
import type { Emotion, Look } from "./expressionLooks";
import { FFLExpression } from "./types";
import { alignMaskQuad } from "./creatorMask";
import { buildWithPackedNormals } from "./packedNormals";
import { CREATOR_NATIVE_GEOMETRY_KEY, readBooleanPreference } from "./preferences";
import { prepareCreatorMesh, creatorMaskTransform, setNativeCreatorLight } from "./creatorHead";
import { applyShine, makeShine, sameEyeImage, irisCenter } from "./eyeShine";
import { creatorMaskColor } from "./creatorColor";
import * as THREE from "three";
import type { CharModel, FFL as FFLContext } from "ffl.js";
import type { ShadingMaterials } from "./shadingStyle";
import type { MiiAccessories } from "./miiData";
import { applyHairTip } from "./hairTip";
import { hatInfo, attachAccessories, modelFlagForAccessories } from "./accessories";

export type { FFLContext };

/**
 * Share one FFL initialization promise per page. The caller supplies the
 * resource bytes and WASM URL. Load FFL modules when initialization starts.
 */
export type FflInitOptions = {
  /** User-supplied FFRA resource, typically AFLResHigh_2_3.dat. */
  resource: ArrayBuffer | Uint8Array;
  /** URL/path the Emscripten module should load `ffl-emscripten.wasm` from. */
  wasmUrl: string;
};

let initPromise: Promise<FFLContext> | null = null;

/**
 * Initialize FFL exactly once. Safe to call repeatedly — subsequent calls
 * return the same in-flight/settled promise. On failure the promise is reset so
 * a later retry (e.g. after the user fixes the .dat path) can run.
 */
export function ensureReady(options: FflInitOptions): Promise<FFLContext> {
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const [{ FFL }, { default: ModuleFFL }] = await Promise.all([
      import("ffl.js"),
      import("ffl.js/ffl-emscripten.cjs"),
    ]);

    return FFL.initWithResource(
      normalizeResource(options.resource),
      ModuleFFL({ locateFile: () => options.wasmUrl }),
    );
  })().catch((error) => {
    initPromise = null;
    throw error;
  });

  return initPromise;
}

/** Whether FFL init has been kicked off (not necessarily finished). */
export function isInitStarted(): boolean {
  return initPromise !== null;
}

const MAX_STANDARD_EXPRESSION = 18;

/**
 * Prepare standard expressions 0..18 and any extra IDs at model creation.
 * Call dispose() when the model is replaced.
 */
export async function createCharModel(
  ffl: FFLContext,
  miiBytes: Uint8Array,
  renderer: THREE.WebGLRenderer,
  materials: ShadingMaterials,
  extraExpressions: readonly number[] = [],
  accessories: MiiAccessories | null = null,
): Promise<CharModel> {
  const { CharModel, FFLCharModelDescDefault, FFLModelFlag, FFLModulateType, makeExpressionFlag } =
    await import("ffl.js");

  const standardExpressions = Array.from(
    { length: MAX_STANDARD_EXPRESSION + 1 },
    (_, index) => index,
  );
  const desc = {
    ...FFLCharModelDescDefault,
    // Hats need FFL's flattened hat hair; full-head coverings drop the hair.
    modelFlag: modelFlagForAccessories(accessories, FFLModelFlag),
    allExpressionFlag: makeExpressionFlag([
      ...standardExpressions,
      ...extraExpressions,
    ]),
  };

  // Skip the constructor's renderer argument so the face textures can be drawn
  // with a different material than the meshes (needed for the 3DS/Wii styles).
  const { toon } = materials;
  // Check the head material, as 3DS and Wii also use Wii U for texture baking.
  const creatorWiiU = !toon && accessories?.modernCreator && "useSpecularModeBlinn" in materials.material.prototype;
  const nativeGeometry = !!accessories?.modernCreator && !!(toon || creatorWiiU)
    && readBooleanPreference(CREATOR_NATIVE_GEOMETRY_KEY, false);
  const build = () => new CharModel(ffl, miiBytes, desc, toon?.ToonHead ?? materials.material);
  const charModel = toon
    ? toon.createToonHead(ffl, build, nativeGeometry)
    : materials.ghost ? createGhostHead(ffl, build) : nativeGeometry ? buildWithPackedNormals(ffl, build) : build();
  if (creatorWiiU) {
    for (const child of charModel.meshes.children) {
      if (child instanceof THREE.Mesh) prepareCreatorMesh(child, charModel.charInfo.hairType, nativeGeometry);
    }
  }
  if (accessories?.facePaint !== undefined) {
    // FFL bakes makeup over this background. The untextured skin meshes
    // also need the same tint, including the nose and exposed forehead.
    const paint = creatorMaskColor(accessories.facePaint);
    charModel.meshes.userData.skinBeforePaint = charModel.facelineColor.clone();
    charModel.facelineColor.copy(paint);
    const { SHAPE_FACELINE, SHAPE_NOSE, SHAPE_FOREHEAD } = FFLModulateType;
    for (const child of charModel.meshes.children) {
      const mesh = child as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
      if ([SHAPE_FACELINE, SHAPE_NOSE, SHAPE_FOREHEAD].includes(mesh.geometry.userData.modulateType)) {
        mesh.material.color = paint.clone();
      }
    }
  }
  if (accessories?.hairTip) {
    for (const child of charModel.meshes.children) {
      const mesh = child as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
      if (mesh.geometry.userData.modulateType === FFLModulateType.SHAPE_HAIR) {
        applyHairTip(mesh.material, accessories.hairTip, Boolean(charModel.charInfo.hairFlip),
          hatInfo(accessories)?.fit === "hat");
      }
    }
  }
  bakeFace(charModel, renderer, materials, accessories, FFLModulateType, desc.resolution, !!extraExpressions.length);
  await attachAccessories(charModel, accessories, materials, !!creatorWiiU && nativeGeometry);
  if (creatorWiiU && nativeGeometry) charModel.meshes.traverse(setNativeCreatorLight);
  return charModel;
}

function bakeFace(
  charModel: CharModel, renderer: THREE.WebGLRenderer, materials: ShadingMaterials,
  accessories: MiiAccessories | null, FFLModulateType: typeof import("ffl.js").FFLModulateType,
  resolution: number, hasExtras = false,
) {
  const { toon } = materials;
  const creatorWiiU = !toon && accessories?.modernCreator && "useSpecularModeBlinn" in materials.material.prototype;
  let textureMaterial = materials.textureMaterial;
  const { rightEye, leftSclera, rightSclera } = accessories ?? {};
  const shine = accessories?.eyeShine ? makeShine(accessories.eyeShine) : null;
  const angle = accessories?.mouthAngle;
  // The mask quad is already scaled differently in X and Y. Rotate in
  // Creator's unscaled 64-unit face grid, then restore the mask aspect.
  const radians = THREE.MathUtils.degToRad(angle ?? 0);
  const aspect = 0.88961464 / 0.9276675;
  const cos = Math.cos(radians), sin = Math.sin(radians);
  let neutralEye: THREE.DataTexture | undefined;
  const eyeTypes = new Map<THREE.DataTexture, number | undefined>();
  const maskTransform = toon || creatorWiiU || materials.ghost ? creatorMaskTransform(resolution) : null;
  const alignFeatures = accessories?.modernCreator && !hasExtras;
  if (maskTransform || angle || shine || rightEye !== undefined || leftSclera !== undefined || rightSclera !== undefined) {
    // FFL draws separate mask quads. Green carries sclera, blue iris.
    // Creator slot 1 (eyeRColor) has positive mask X, on viewer right.
    textureMaterial = class extends materials.textureMaterial {
      onBeforeRender(...args: Parameters<THREE.Material["onBeforeRender"]>) {
        super.onBeforeRender(...args);
        const geometry = args[3];
        const type = geometry.userData.modulateType;
        if (angle && type === FFLModulateType.MOUTH) {
          geometry.computeBoundingBox();
          const box = geometry.boundingBox!;
          const cy = (box.min.y + box.max.y) / 2;
          // Three recomputes modelViewMatrix before each material callback.
          args[4].modelViewMatrix.premultiply(new THREE.Matrix4().set(
            cos, -sin * aspect, 0, sin * aspect * cy - angle * 0.06 / 32,
            sin / aspect, cos, 0, (1 - cos) * cy,
            0, 0, 1, 0,
            0, 0, 0, 1,
          ));
        }
        if (maskTransform && type >= FFLModulateType.MUSTACHE && type <= FFLModulateType.MOLE) {
          if (alignFeatures &&
              (type === FFLModulateType.EYE || type === FFLModulateType.EYEBROW || type === FFLModulateType.MOUTH)) {
            alignMaskQuad(geometry);
          }
          args[4].modelViewMatrix.premultiply(maskTransform);
        }
        if (type !== FFLModulateType.EYE) return;
        geometry.computeBoundingBox();
        const box = geometry.boundingBox;
        if (!box) return;
        const right = box.min.x + box.max.x > 0;
        if (shine) {
          const material = this as unknown as THREE.ShaderMaterial & { map?: THREE.DataTexture };
          // FFL draws neutral first. Expressions can replace either eye map.
          const map = material.map;
          if (map) {
            neutralEye ??= map;
            if (!eyeTypes.has(map)) {
              const same = map === neutralEye || sameEyeImage(map.image, neutralEye.image);
              // In the standard set, only surprise replaces an eye
              // with another visible iris. Blinks and winks close it.
              if (same) eyeTypes.set(map, charModel.charInfo.eyeType);
              else if (hasExtras) eyeTypes.set(map, undefined);
              else eyeTypes.set(map, irisCenter(map.image) ? 61 : 60);
            }
            applyShine(material, shine, right, eyeTypes.get(map));
          }
        }
        const sclera = right ? rightSclera : leftSclera;
        if (sclera !== undefined && "colorG" in this) this.colorG = creatorMaskColor(sclera);
        if (right && rightEye !== undefined && "colorB" in this) this.colorB = creatorMaskColor(rightEye);
      }
    };
  }
  try {
    charModel.initTextures(renderer, textureMaterial);
  } finally {
    shine?.dispose();
  }
}

function normalizeResource(resource: ArrayBuffer | Uint8Array): Uint8Array {
  return resource instanceof Uint8Array ? resource : new Uint8Array(resource);
}

// FFL.js v2.2.2 stores eye type and scale as little-endian i32s in FFLiCharInfo.
// Prepare the mouth pair on edit/load. Keep the original head, rig and accessories.
export async function replaceExpressionPair(
  model: CharModel,
  ffl: FFLContext,
  renderer: THREE.WebGLRenderer,
  materials: ShadingMaterials,
  emotion: Emotion,
  look: Look,
  accessories: MiiAccessories | null,
) {
  const { CharModel, FFLCharModelDescDefault, FFLModelFlag, makeExpressionFlag, FFLModulateType } =
    await import("ffl.js");
  const bytes = model.charInfoBytes.slice();
  const view = new DataView(bytes.buffer);
  if (look.eyeType !== undefined) view.setInt32(32, look.eyeType, true);
  if (look.eyeScale !== undefined) view.setInt32(40, look.eyeScale, true);
  const source = [look.face, look.face + FFLExpression.OpenMouth];
  const masks = new CharModel(ffl, bytes, {
    ...FFLCharModelDescDefault,
    modelFlag: FFLCharModelDescDefault.modelFlag | FFLModelFlag.NEW_MASK_ONLY,
    allExpressionFlag: makeExpressionFlag([0, ...source]),
  }, materials.material);
  try {
    // FFL substitutes fixed eyes on some emotions (including surprise).
    // Mask 0 is drawn first. Borrow its eyes for subsequent masks while FFL
    // still owns all the draw scenes, preserving the emotion's brows and mouth.
    const draw = Object.create(renderer) as THREE.WebGLRenderer;
    let eyes: THREE.Mesh[] | undefined;
    draw.render = (scene, camera) => {
      const parts = scene.children.filter((part): part is THREE.Mesh =>
        (part as THREE.Mesh).geometry?.userData.modulateType === FFLModulateType.EYE);
      if (!parts.length || !eyes) {
        if (parts.length) eyes = parts;
        return renderer.render(scene, camera);
      }
      const neutralEyes = eyes;
      if (parts.length !== neutralEyes.length) throw new Error("Unexpected FFL eye count");
      const originals = parts.map(part => [part.geometry, part.material] as const);
      try {
        parts.forEach((part, i) => {
          part.geometry = neutralEyes[i].geometry;
          part.material = neutralEyes[i].material;
        });
        renderer.render(scene, camera);
      } finally {
        parts.forEach((part, i) => {
          [part.geometry, part.material] = originals[i];
        });
      }
    };
    bakeFace(masks, look.eyeType === undefined ? renderer : draw, materials, accessories, FFLModulateType, FFLCharModelDescDefault.resolution);
    if (source.some(id => !masks.getMask(id))) throw new Error("Missing expression masks");
    // Transfer ownership so FFL disposes each target exactly once.
    for (const id of source) {
      const target = emotion + (id - look.face);
      model._maskTargets[target]?.dispose();
      model._maskTargets[target] = masks._maskTargets[id];
      masks._maskTargets[id] = null;
    }
    model.setExpression(model.expression);
  } finally {
    masks.dispose();
  }
}

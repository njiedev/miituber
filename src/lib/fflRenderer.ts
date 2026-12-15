import { creatorColor } from "./creatorColor";
import type * as THREE from "three";
import type { CharModel, FFL as FFLContext } from "ffl.js";
import type { ShadingMaterials } from "./shadingStyle";
import type { MiiAccessories } from "./miiData";
import { attachAccessories, modelFlagForAccessories } from "./accessories";

export type { FFLContext };

/**
 * Share one FFL initialization promise per page. The caller supplies the
 * resource bytes and WASM URL. Load FFL modules when initialization starts.
 */
export type FflInitOptions = {
  /** Raw bytes of AFLResHigh_2_3.dat (user-supplied). */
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
  const charModel = new CharModel(ffl, miiBytes, desc, materials.material);
  if (accessories?.facePaint !== undefined) {
    // FFL bakes makeup over this background. The untextured skin meshes
    // also need the same tint, including the nose and exposed forehead.
    const paint = creatorColor(accessories.facePaint);
    charModel.facelineColor.copy(paint);
    const { SHAPE_FACELINE, SHAPE_NOSE, SHAPE_FOREHEAD } = FFLModulateType;
    for (const child of charModel.meshes.children) {
      const mesh = child as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
      if ([SHAPE_FACELINE, SHAPE_NOSE, SHAPE_FOREHEAD].includes(mesh.geometry.userData.modulateType)) {
        mesh.material.color = paint.clone();
      }
    }
  }
  let textureMaterial = materials.textureMaterial;
  if (accessories?.rightEye !== undefined) {
    const iris = creatorColor(accessories.rightEye);
    // FFL renders each eye as a separate quad in mask coordinates. The
    // character's right eye is on the left, and blue encodes the iris.
    textureMaterial = class extends materials.textureMaterial {
      onBeforeRender(...args: Parameters<THREE.Material["onBeforeRender"]>) {
        super.onBeforeRender(...args);
        const geometry = args[3];
        if (geometry.userData.modulateType !== FFLModulateType.EYE) return;
        geometry.computeBoundingBox();
        const box = geometry.boundingBox;
        if (box && box.min.x + box.max.x < 0 && "colorB" in this) {
          this.colorB = iris;
        }
      }
    };
  }
  charModel.initTextures(renderer, textureMaterial);
  await attachAccessories(charModel, accessories);
  return charModel;
}

function normalizeResource(resource: ArrayBuffer | Uint8Array): Uint8Array {
  return resource instanceof Uint8Array ? resource : new Uint8Array(resource);
}

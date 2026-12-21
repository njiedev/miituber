import { useCreatorGhost } from "./creatorGhost";
import { hatInfo } from "./accessories";
import * as THREE from "three";
import type { CharModel } from "ffl.js";
import { createCharModel, type FFLContext } from "./fflRenderer";
import type { MiiAccessories } from "./miiData";
import {
  adjustCameraForBodyHead,
  getFaceCamera,
  type BodyModel,
} from "ffl.js/helpers/BodyUtilities.js";
import { attachBodyToCharModel, type BodyStyle, type AttachedBody } from "./bodyModel";
import { DEFAULT_SHADING_STYLE, loadShadingMaterials } from "./shadingStyle";

/**
 * In-process Mii thumbnail rendering.
 *
 * Uses the workspace FFL.js pipeline on a temporary transparent canvas.
 */
const THUMBNAIL_SIZE = 256;

export async function renderMiiThumbnailDataUrl(
  ffl: FFLContext,
  miiBytes: Uint8Array,
  accessories: MiiAccessories | null = null,
  bodyStyle: BodyStyle = "stock",
  shading = DEFAULT_SHADING_STYLE,
): Promise<string> {
  const canvas = document.createElement("canvas");
  canvas.width = THUMBNAIL_SIZE;
  canvas.height = THUMBNAIL_SIZE;

  let charModel: CharModel | null = null;
  let attachedBody: AttachedBody | null = null;
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    canvas,
    preserveDrawingBuffer: true,
  });

  try {
    renderer.setPixelRatio(1);
    renderer.setSize(THUMBNAIL_SIZE, THUMBNAIL_SIZE, false);
    // Correct colors to sRGB space.
    THREE.ColorManagement.enabled = false;
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    renderer.setClearColor(0x000000, 0);

    const materials = await loadShadingMaterials(shading, useCreatorGhost(accessories));
    charModel = await createCharModel(ffl, miiBytes, renderer, materials, [], accessories);
    attachedBody = await attachBodyToCharModel(charModel, materials, undefined, accessories, bodyStyle);

    const scene = new THREE.Scene();
    scene.background = null;
    scene.add(attachedBody.body.model);
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.4);
    keyLight.position.set(1.4, 2.1, 2.8);
    scene.add(keyLight);
    scene.add(new THREE.AmbientLight(0xffffff, 1.5));

    const settlingCamera = new THREE.PerspectiveCamera(35, 1, 0.01, 1000);
    settlingCamera.position.set(0, 10, 80);
    settlingCamera.lookAt(0, 10, 0);
    renderer.render(scene, settlingCamera);

    const camera = createThumbnailCamera(attachedBody.body);
    if (accessories && hatInfo(accessories)) {
      // Tall and wide hats can extend outside the standard face portrait.
      camera.updateMatrixWorld();
      const bounds = new THREE.Box3().setFromObject(charModel.meshes, true)
        .applyMatrix4(camera.matrixWorldInverse);
      const extent = Math.max(bounds.max.y, -bounds.min.x, bounds.max.x);
      const distance = extent / (0.94 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
      camera.translateZ(Math.max(0, distance + bounds.max.z));
    }
    renderer.render(scene, camera);
    return canvas.toDataURL("image/png");
  } finally {
    charModel?.dispose();
    if (attachedBody) {
      attachedBody.disposeBodyModel(attachedBody.body.model);
      attachedBody.body.mixer.uncacheRoot(attachedBody.body.model);
    }
    renderer.dispose();
    renderer.forceContextLoss();
  }
}

function createThumbnailCamera(body: BodyModel) {
  const camera = getFaceCamera();
  camera.fov = 50; // Adjust FOV to look more visually distinct.
  camera.near = 10;
  camera.far = 10000;
  camera.updateProjectionMatrix(); // Apply new FOV.
  // Bring camera back a little bit.
  camera.position.y -= 0.7;
  camera.position.z -= 40;
  adjustCameraForBodyHead(camera, body);

  return camera;
}

import { attachBodyAccessory } from "./bodyAccessories";
import { ghostFavorite, shadeGhost } from "./creatorGhost";
import { createBodyWardrobe } from "./bodyStyle";
import { applyOutfitDyes, outfitMaps, wardrobeColors } from "./outfitMaps";
import { loadPackBody, type PackStyle } from "./bodyPack";
import { attachPackHead, preparePackMeshes, scalePackRig } from "./packRig";
import { buildRoundedBody } from "./roundedBody";
import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { creatorColor } from "./creatorColor";
import { setNativeCreatorLight } from "./creatorHead";
import { CREATOR_NATIVE_GEOMETRY_KEY, readBooleanPreference } from "./preferences";
import type { MiiAccessories } from "./miiData";
import type { CharModel } from "ffl.js";
import type { BodyModel } from "ffl.js/helpers/BodyUtilities.js";
import { needsColorInfo, type ShadingMaterials } from "./shadingStyle";

/** Body GLBs live in public/body/ and are served from the web root. */
export const BODY_MODEL_URLS = ["/body/male.glb", "/body/female.glb"] as const;

export type BodyStyle = "stock" | "rounded" | PackStyle;

export type AttachedBody = {
  setBodyStyle: ReturnType<typeof createBodyWardrobe>;
  bodyStyle: BodyStyle;
  body: BodyModel;
  headRoot: THREE.Object3D;
  disposeBodyModel: (model: THREE.Object3D) => void;
};

let bodyTemplatesPromise: Promise<[GLTF, GLTF]> | null = null;
let skeletonExtensionsReady = false;

export function createBodyModelLoader(): GLTFLoader {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  return loader;
}

/** Load both body GLB templates once and cache the shared promise. */
export function loadBodyTemplates(
  loader = createBodyModelLoader(),
): Promise<[GLTF, GLTF]> {
  if (!bodyTemplatesPromise) {
    bodyTemplatesPromise = Promise.all([
      loader.loadAsync(BODY_MODEL_URLS[0]),
      loader.loadAsync(BODY_MODEL_URLS[1]),
    ]);
  }
  return bodyTemplatesPromise;
}

export async function attachBodyToCharModel(
  charModel: CharModel,
  materials: ShadingMaterials,
  loader?: GLTFLoader,
  cosmetics?: MiiAccessories | null,
  bodyStyle: BodyStyle = "stock",
): Promise<AttachedBody> {
  const [
    {
      prepareBodyForCharModel,
      attachHeadToBody,
      applyMaterialToGroup,
      disposeModel,
    },
    { detectModelDesc, applyScaleDescToBones },
    { addSkeletonScalingExtensions },
    { PantsColor, pantsColors },
    { clone: cloneSkinned },
  ] = await Promise.all([
    import("ffl.js/helpers/BodyUtilities.js"),
    import("ffl.js/helpers/ModelScaleDesc.js"),
    import("ffl.js/helpers/SkeletonScalingExtensions.js"),
    import("ffl.js"),
    import("three/examples/jsm/utils/SkeletonUtils.js"),
  ]);

  if (!skeletonExtensionsReady) {
    addSkeletonScalingExtensions(THREE.Skeleton);
    skeletonExtensionsReady = true;
  }

  const pack = bodyStyle === "stock" || bodyStyle === "rounded" ? null : bodyStyle;
  const gender = charModel.charInfo.gender === 1 ? 1 : 0;
  const gltf = pack ? await loadPackBody(loader ?? createBodyModelLoader(), pack, gender === 1)
    : (await loadBodyTemplates(loader))[gender];

  const model = cloneSkinned(gltf.scene);
  const rounded = bodyStyle === "rounded" ? buildRoundedBody(model, gender === 1) : null;
  const animations = gltf.animations;
  const mixer = new THREE.AnimationMixer(model);
  const clip = animations.find((a) => a.name === (pack ? "Pose.01" : "Wait")) ?? animations[0];
  if (clip) mixer.clipAction(clip).play();
  mixer.update(0);

  const body: BodyModel = {
    model,
    animations,
    mixer,
    scaleDesc: pack === "streetpass"
      ? { root: "rootPs", head: "Head", xyz: [], xyzYMin1: [], yxz: [], scalar: [], none: [] }
      : detectModelDesc(model),
  };

  const pantsColor = cosmetics?.pants === undefined
    ? pantsColors[PantsColor.GrayNormal].clone()
    : creatorColor(cosmetics.pants);
  const shirtColor = cosmetics?.shirt === undefined
    ? charModel.favoriteColor : creatorColor(cosmetics.shirt);
  if (pack) {
    const colors = {
      shirt: shirtColor, pants: pantsColor,
      shoes: cosmetics?.shoes === undefined ? new THREE.Color(0xffffff) : creatorColor(cosmetics.shoes),
      skin: materials.ghost ? charModel.facelineColor : charModel.meshes.userData.skinBeforePaint ?? charModel.facelineColor,
    };
    const layered = "modulateMode" in materials.material.prototype;
    const dyes = layered && cosmetics?.modernCreator
      ? wardrobeColors(colors, charModel.favoriteColor, cosmetics) : colors;
    const maps = pack === "miitomo" ? await outfitMaps(gender === 1, cosmetics?.outfit,
      dyes,
      cosmetics?.outfitVariant, layered) : undefined;
    preparePackMeshes(model, pack, gender === 1, cosmetics?.outfit, dyes,
      cosmetics?.shirt !== undefined && needsColorInfo(materials.material), maps, layered, cosmetics?.outfitVariant);
    scalePackRig(model, pack, charModel.getBodyScale());
  } else if (rounded) {
    // FFL's stock helper assumes only the last surface is pants and all
    // others share the shirt tint. Assign each surface its own shader role.
    const tint = (mesh: typeof rounded.shirt, color: THREE.Color, modulateType: number) => {
      mesh.material.color.copy(color);
      if ("modulateMode" in materials.material.prototype) {
        mesh.geometry.userData = { modulateMode: 0, modulateType };
      }
    };
    // Switch adds highlights from the favorite-color table for type 9.
    // A custom shirt needs neutral highlights, like the pants.
    const customShirt = cosmetics?.shirt !== undefined && needsColorInfo(materials.material);
    tint(rounded.shirt, shirtColor, customShirt ? 10 : 9);
    tint(rounded.skin, charModel.meshes.userData.skinBeforePaint ?? charModel.facelineColor, 3);
    tint(rounded.shoes, creatorColor(cosmetics?.shoes ?? 8), 10);
    tint(rounded.pants, pantsColor, 10);
    const skeleton = rounded.shirt.skeleton;
    applyScaleDescToBones(skeleton.bones, charModel.getBodyScale(), body.scaleDesc);
    // Keep the editor axes and clip tracks. Shorter arms and a wider
    // shoulder span bring the wrists closer to the hem in the idle pose.
    for (const bone of skeleton.bones) {
      // "scalling" is the field name in FFL's SkeletonScalingExtensions.
      const scale = (bone as THREE.Bone & { scalling?: THREE.Vector3 }).scalling;
      if (!scale) continue;
      if (/^arm_[lr][12]$/.test(bone.name)) scale.x *= .9;
      if (bone.name === "chest") scale.x *= 1.08;
    }
    skeleton.update();
  } else {
    prepareBodyForCharModel(body, materials.material, shirtColor, charModel.getBodyScale(), pantsColor);
  }
  // Switch requires colorInfo even on stock meshes prepared by FFL.
  if (pack || rounded || needsColorInfo(materials.material)) {
    const bodyMaterial = pack && materials.toon ? materials.toon.ToonHead : materials.material;
    applyMaterialToGroup(body.model, bodyMaterial, charModel.getColorInfo());
    // Wii U uses the head rim on both base bodies and layered garments.
    if (pack && "useSpecularModeBlinn" in materials.material.prototype) {
      // At equal depth the later fragment wins. OpenMii draws the face
      // before the shirt, while FFL's one-based ordering puts it after.
      if (cosmetics?.modernCreator) {
        if (!materials.toon && readBooleanPreference(CREATOR_NATIVE_GEOMETRY_KEY, false)) model.traverse(setNativeCreatorLight);
        for (const mesh of charModel.meshes.children) {
          if (mesh instanceof THREE.Mesh && mesh.geometry.userData.modulateType === 0) mesh.renderOrder = -1;
        }
      }
      if (!materials.toon) model.traverse(node => {
        if (node instanceof THREE.Mesh && node.material.uniforms?.u_rim_color) {
          node.material.uniforms.u_rim_color.value = new THREE.Color(.3, .3, .3);
        }
      });
    }
    if (pack === "miitomo") {
      const skin = needsColorInfo(materials.material)
        ? new materials.material({ modulateType: 3, colorInfo: charModel.getColorInfo() }) : null;
      applyOutfitDyes(body.model, skin instanceof THREE.ShaderMaterial ? skin.uniforms : undefined);
      skin?.dispose();
    }
  }

  if (materials.ghost && cosmetics?.ghost) {
    const paint = cosmetics.facePaint;
    const tint = paint === undefined
      ? ghostFavorite(charModel.charInfo.favoriteColor, charModel.favoriteColor)
      : creatorColor(paint);
    const skin = new materials.material({ modulateType: 3 });
    if (skin instanceof THREE.ShaderMaterial) {
      shadeGhost(charModel.meshes, tint, true, paint !== undefined, skin);
      shadeGhost(model, tint, false, false, skin);
    }
    skin.dispose();
  }

  const setBodyStyle = bodyStyle === "stock" ? createBodyWardrobe(model, gender === 1) : () => {};
  if (cosmetics?.acce) await attachBodyAccessory(model, charModel.charInfo.favoriteColor, cosmetics, bodyStyle, gltf.scene, gender);
  const headPivot = new THREE.Group();
  headPivot.name = "head-pivot";
  headPivot.add(charModel.meshes);
  if (pack) attachPackHead(model, headPivot, pack);
  else attachHeadToBody(body, headPivot);

  return {
    body,
    setBodyStyle,
    bodyStyle,
    headRoot: charModel.meshes,
    disposeBodyModel: disposeModel,
  };
}

export function computeVisualBox(model: THREE.Object3D): THREE.Box3 {
  model.updateMatrixWorld(true);
  const box = new THREE.Box3();
  // FFL scales individual joints inside Skeleton.update(), so Three's CPU
  // computeBoundingBox (which reads bone.matrixWorld) misses body proportions.
  // Update even hidden skeletons so the neck attachment is positioned on load.
  const skeletons = new Set<THREE.Skeleton>();
  model.traverse(node => {
    if (node instanceof THREE.SkinnedMesh) skeletons.add(node.skeleton);
  });
  skeletons.forEach(skeleton => skeleton.update());

  const vertex = new THREE.Vector3();
  const point = new THREE.Vector3();
  const weighted = new THREE.Vector3();
  const bone = new THREE.Matrix4();
  const world = new THREE.Matrix4();
  model.traverse(mesh => {
    if (!(mesh instanceof THREE.Mesh)) return;
    if (!(mesh instanceof THREE.SkinnedMesh)) {
      box.expandByObject(mesh, true);
      return;
    }
    const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
    world.multiplyMatrices(mesh.matrixWorld, mesh.bindMatrixInverse);
    for (let i = 0; i < position.count; i++) {
      vertex.fromBufferAttribute(position, i).applyMatrix4(mesh.bindMatrix);
      point.set(0, 0, 0);
      for (let j = 0; j < 4; j++) {
        const weight = skinWeight.getComponent(i, j);
        if (!weight) continue;
        bone.fromArray(mesh.skeleton.boneMatrices!, 16 * skinIndex.getComponent(i, j));
        point.addScaledVector(weighted.copy(vertex).applyMatrix4(bone), weight);
      }
      box.expandByPoint(point.applyMatrix4(world));
    }
  });
  return box;
}

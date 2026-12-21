import { isBodyAccessoryPart } from "./bodyAccessories";
import { useCreatorGhost } from "./creatorGhost";
import { ArmMotion } from "./armMotion";
import type { BodyStyle as Outfit } from "./bodyStyle";
import * as THREE from "three";
import { UpperBodyFollow, normalizeBodyIntensity } from "./upperBodyFollow";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { CharModel } from "ffl.js";
import type { BodyModel } from "ffl.js/helpers/BodyUtilities.js";
import type { HeadRotation } from "./types";
import { FFLExpression } from "./types";
import { emotions, parseLooks, type Emotion, type ExpressionLooks, type Look } from "./expressionLooks";
import { createCharModel, replaceExpressionPair, type FFLContext } from "./fflRenderer";
import type { MiiAccessories } from "./miiData";
import {
  attachBodyToCharModel,
  computeVisualBox,
  type AttachedBody,
  type BodyStyle,
} from "./bodyModel";
import {
  DEFAULT_SHADING_STYLE,
  loadShadingMaterials,
  type ShadingStyle,
} from "./shadingStyle";

const FFL_SUPPORTED_EXPRESSION_COUNT = Object.values(FFLExpression).filter(
  (value): value is FFLExpression => typeof value === "number",
).length;

type MeshWithMaterial = THREE.Mesh<
  THREE.BufferGeometry,
  THREE.Material | THREE.Material[]
>;

export type AvatarLoadResult = {
  meshCount: number;
  expressionCount: number;
  size: [number, number, number];
  center: [number, number, number];
  scale: number;
};

export type AvatarSceneCallbacks = {
  onRig?: (style: BodyStyle, poses: string[]) => void;
  onRenderFps?: (fps: number) => void;
};

export type AvatarBackground = {
  color: string;
  transparent: boolean;
};

/**
 * Where the camera looks, as a fraction up the model's bounding box (0 = feet,
 * 1 = top of head). 0.5 centers the whole body vertically in the frame.
 */
const FRAME_VERTICAL_FOCUS = 0.5;

/** Breathing room around the model when fitting it to the viewport. */
const FRAME_FIT_MARGIN = 1.15;

export class AvatarScene {
  private static readonly DEFAULT_BACKGROUND = new THREE.Color(0xe8f0f7);

  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(35, 1, 0.01, 100);
  private readonly renderer: THREE.WebGLRenderer;
  private readonly modelRoot = new THREE.Group();
  private readonly controls: OrbitControls;

  private currentModel: THREE.Object3D | null = null;
  private charModel: CharModel | null = null;
  private bodyModel: BodyModel | null = null;
  /** What head-tracking rotates: the head group alone when a body is attached. */
  private headRoot: THREE.Object3D | null = null;
  /** Captured disposeModel() from BodyUtilities so sync teardown can use it. */
  private disposeBodyModelFn: ((model: THREE.Object3D) => void) | null = null;
  private outfit: Outfit = "classic";
  private wardrobe: AttachedBody["setBodyStyle"] | null = null;
  private bodyVisible = true;
  private arms?: ArmMotion;
  private idleSway = 0;
  private upperBodyFollowEnabled = false;
  private upperBodyFollow: UpperBodyFollow | null = null;
  private upperBodyIntensity = 100;
  private trackedYaw = 0;
  private lastPoseAt = performance.now();
  private bodyStyle: BodyStyle = "stock";
  private builtBodyStyle: BodyStyle = "stock";
  private shadingStyle: ShadingStyle = DEFAULT_SHADING_STYLE;
  /** Style the current model was built with; differs from shadingStyle while a rebuild is pending. */
  private builtShadingStyle: ShadingStyle | null = null;
  /** Source of the current model, kept so a style change can rebuild it. */
  private loadedMii: {
    bytes: Uint8Array;
    ffl: FFLContext;
    accessories: MiiAccessories | null;
    looks: ExpressionLooks;
  } | null = null;
  /** Model builds are async; chaining them keeps a style change from racing a load. */
  private modelTask: Promise<unknown> = Promise.resolve();
  private expressionIndex = 0;
  private headRotation: HeadRotation | null = null;
  private renderFrameCount = 0;
  private lastRenderFpsAt = performance.now();
  /** World-space point the camera orbits/points at (the framed model's center). */
  private readonly framedTarget = new THREE.Vector3();
  /** Camera distance from framedTarget that fits the model in view. */
  private framedDistance = 3;
  /** Cached model bounds (skinning-aware) so re-framing on an aspect change
   *  never re-measures the mesh. */
  private readonly modelCenter = new THREE.Vector3();
  private readonly modelSize = new THREE.Vector3();
  private hasFraming = false;
  /** True once the user orbits/zooms away from the default view; while set,
   *  resize() keeps their camera instead of re-fitting to the model. */
  private userAdjustedView = false;
  /** Last canvas pixel size, so resize() only re-fits when the shape changes. */
  private lastViewWidth = 0;
  private lastViewHeight = 0;
  private background: AvatarBackground = {
    color: "#e8f0f7",
    transparent: false,
  };

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly callbacks: AvatarSceneCallbacks = {},
  ) {
    this.scene.background = AvatarScene.DEFAULT_BACKGROUND;
    this.scene.add(this.modelRoot);

    this.camera.position.set(0, 0.05, 3);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      canvas,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    // Correct colors to sRGB space.
    THREE.ColorManagement.enabled = false;
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.4);
    keyLight.position.set(1.8, 2.5, 2.6);
    this.scene.add(keyLight);
    this.scene.add(new THREE.AmbientLight(0xffffff, 1.35));

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.target.set(0, 0, 0);
    this.controls.minDistance = 1.2;
    this.controls.maxDistance = 6;
    // "start" only fires on user input (drag/scroll), not on controls.update().
    this.controls.addEventListener("start", () => {
      this.userAdjustedView = true;
    });

    this.resize();
    this.animate();
  }

  /**
   * Render a Mii from its raw bytes via FFL.js. `ensureReady()` in
   * fflRenderer must have resolved; pass its `FFLContext` handle in as `ffl`.
   */
  async loadModelFromMiiBytes(
    miiBytes: Uint8Array,
    ffl: FFLContext,
    accessories: MiiAccessories | null = null,
    looks: ExpressionLooks = {},
  ): Promise<AvatarLoadResult> {
    return this.enqueueModelTask(async () => {
      this.disposeCurrentModel();
      const style = this.shadingStyle;
      const built = await this.buildModel(miiBytes, ffl, style, accessories, looks);
      this.loadedMii = { bytes: miiBytes, ffl, accessories, looks };
      const meshCount = this.installModel(built.charModel, built.attached, style);

      const framing = this.frameModel(built.attached.body.model);
      this.setExpression(0);

      return {
        meshCount,
        expressionCount: FFL_SUPPORTED_EXPRESSION_COUNT,
        ...framing,
      };
    });
  }

  setBodyStyle(style: BodyStyle, force = false): Promise<void> {
    this.bodyStyle = style;
    return this.rebuildAppearance(force);
  }

  /**
   * Switch the lighting style. A loaded model is rebuilt rather than having its
   * materials swapped in place: the face textures are drawn differently per
   * style, so a rebuild is the one path that is correct for every style.
   */
  setShadingStyle(style: ShadingStyle): Promise<void> {
    this.shadingStyle = style;
    return this.rebuildAppearance();
  }

  refreshLocalAssets() {
    return this.rebuildAppearance(true);
  }

  private rebuildAppearance(force = false): Promise<void> {
    return this.enqueueModelTask(async () => {
      // Rapid changes queue several rebuilds; only the latest style matters.
      const target = this.shadingStyle;
      if (!this.loadedMii || (!force && target === this.builtShadingStyle && this.bodyStyle === this.builtBodyStyle)) return;

      const { bytes, ffl, accessories, looks } = this.loadedMii;
      const built = await this.buildModel(bytes, ffl, target, accessories, looks);
      const refit = (force || built.attached.bodyStyle !== this.builtBodyStyle) && !this.userAdjustedView;
      this.disposeCurrentModel();
      this.loadedMii = { bytes, ffl, accessories, looks };
      this.installModel(built.charModel, built.attached, target);
      if (refit) {
        this.renderer.render(this.scene, this.camera);
        this.frameModel(built.attached.body.model);
      }
    });
  }

  setLook(emotion: Emotion, look: Look) {
    return this.enqueueModelTask(async () => {
      if (!this.charModel || !this.loadedMii || !this.builtShadingStyle) {
        throw new Error("No avatar loaded");
      }
      const materials = await loadShadingMaterials(this.builtShadingStyle, useCreatorGhost(this.loadedMii.accessories));
      await replaceExpressionPair(this.charModel, this.loadedMii.ffl, this.renderer, materials, emotion, look, this.loadedMii.accessories);
      this.loadedMii.looks = parseLooks({ ...this.loadedMii.looks, [emotion]: look });
    });
  }

  setExpression(index: number) {
    this.expressionIndex = index;
    this.charModel?.setExpression(index);
  }

  setHeadRotation(rotation: HeadRotation, trackedYaw = rotation.yaw) {
    this.headRotation = rotation;
    this.trackedYaw = trackedYaw;
    this.applyHeadPose(0);
  }

  setUpperBodyIntensity(intensity: number) {
    this.upperBodyIntensity = normalizeBodyIntensity(intensity);
  }

  playGesture(name: string) {
    return this.bodyVisible && this.arms?.play(name);
  }

  setIdleSway(enabled: number) {
    this.idleSway = enabled;
  }

  setUpperBodyFollow(enabled: boolean) {
    this.upperBodyFollowEnabled = enabled;
    this.applyHeadPose(0);
  }

  private applyHeadPose(dt: number) {
    const rotation = this.headRotation ?? { pitch: 0, yaw: 0, roll: 0 };
    if (this.upperBodyFollow) {
      this.upperBodyFollow.update(
        rotation, this.trackedYaw, this.upperBodyFollowEnabled && this.bodyVisible,
        dt, this.upperBodyIntensity, this.bodyVisible ? this.idleSway : 0,
      );
      return;
    }
    // With a body attached, rotate only the head group (childed to the neck
    // bone) so the head turns on the body; otherwise rotate the whole model.
    const target = this.headRoot ?? this.currentModel;
    if (!target) return;

    target.rotation.set(
      THREE.MathUtils.degToRad(rotation.pitch),
      THREE.MathUtils.degToRad(rotation.yaw),
      THREE.MathUtils.degToRad(rotation.roll),
    );
  }

  headClientPosition(): { x: number; y: number } | null {
    const target = this.headRoot ?? this.currentModel;
    if (!target) return null;

    const rect = this.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;

    const world = new THREE.Vector3();
    target.getWorldPosition(world);
    world.project(this.camera);
    return {
      x: rect.left + ((world.x + 1) / 2) * rect.width,
      y: rect.top + ((1 - world.y) / 2) * rect.height,
    };
  }

  setOutfit(style: Outfit) {
    this.wardrobe?.(style);
    this.outfit = style;
    if (this.bodyModel) this.frameModel(this.bodyModel.model, true);
  }

  setBodyVisible(visible: boolean) {
    this.bodyVisible = visible;
    if (!visible) this.arms?.reset();
    this.applyHeadPose(0);
    this.applyBodyVisibility();
    if (this.bodyModel) this.frameModel(this.bodyModel.model, true);
  }

  private enqueueModelTask<T>(task: () => Promise<T>): Promise<T> {
    const run = this.modelTask.then(task, task);
    this.modelTask = run.catch(() => undefined);
    return run;
  }

  private async buildModel(
    miiBytes: Uint8Array,
    ffl: FFLContext,
    style: ShadingStyle,
    accessories: MiiAccessories | null,
    looks: ExpressionLooks,
  ): Promise<{ charModel: CharModel; attached: AttachedBody }> {
    const bodyStyle = this.bodyStyle;
    const materials = await loadShadingMaterials(style, useCreatorGhost(accessories));
    const charModel = await createCharModel(
      ffl,
      miiBytes,
      this.renderer,
      materials,
      [],
      accessories,
    );
    try {
      for (const emotion of emotions) {
        const look = looks[emotion];
        if (look) await replaceExpressionPair(charModel, ffl, this.renderer, materials, emotion, look, accessories);
      }
      // Attach a scaled body; the head is parented onto its neck bone, so the
      // body's root is what gets added to the scene and framed.
      const attached = await attachBodyToCharModel(charModel, materials, undefined, accessories, bodyStyle);
      return { charModel, attached };
    } catch (error) {
      charModel.dispose();
      throw error;
    }
  }

  /** Put a built model in the scene and restore pose state. Returns the mesh count. */
  private installModel(
    charModel: CharModel,
    attached: AttachedBody,
    style: ShadingStyle,
  ): number {
    this.charModel = charModel;
    this.builtBodyStyle = attached.bodyStyle;
    this.builtShadingStyle = style;
    this.wardrobe = attached.setBodyStyle;
    try {
      this.wardrobe(this.outfit);
    } catch (error) {
      console.warn("Using classic body on an incompatible rig", error);
    }
    this.bodyModel = attached.body;
    this.currentModel = attached.body.model;
    this.arms = new ArmMotion(attached.body.model, attached.body.animations);
    this.callbacks.onRig?.(attached.bodyStyle, this.arms.poses);
    this.headRoot = attached.headRoot;
    const chest = this.currentModel.getObjectByName("chest") ?? this.currentModel.getObjectByName("Spine_2") ?? this.currentModel.getObjectByName("bodyPs");
    const headBone = this.currentModel.getObjectByName(attached.body.scaleDesc.head);
    this.upperBodyFollow = chest && headBone
      ? new UpperBodyFollow(chest, attached.bodyStyle === "miitomo" ? this.headRoot.parent! : headBone, this.headRoot)
      : null;
    this.disposeBodyModelFn = attached.disposeBodyModel;
    // A hidden skinned mesh skips Three's skeleton update. Settle FFL's
    // neck attachment once even on head-only reloads and shader changes.
    if (!this.bodyVisible) {
      this.currentModel.updateMatrixWorld(true);
      const skeletons = new Set<THREE.Skeleton>();
      this.currentModel.traverse((child) => {
        const mesh = child as THREE.SkinnedMesh;
        if (mesh.isSkinnedMesh) skeletons.add(mesh.skeleton);
      });
      for (const skeleton of skeletons) skeleton.update();
    }
    this.applyBodyVisibility();

    let meshCount = 0;
    this.currentModel.traverse((child) => {
      const mesh = child as MeshWithMaterial;
      if (!mesh.isMesh) return;
      meshCount += 1;
      mesh.frustumCulled = false;
    });

    this.modelRoot.add(this.currentModel);
    this.setExpression(this.expressionIndex);
    if (this.headRotation) this.setHeadRotation(this.headRotation, this.trackedYaw);
    return meshCount;
  }

  private applyBodyVisibility() {
    if (!this.bodyModel) return;

    // Keep the skinned meshes in Three's update pass. FFL positions the
    // head on the scaled neck during Skeleton.update(), even in head-only mode.
    const headPivot = this.bodyModel.model.getObjectByName("head-pivot") ?? null;
    this.bodyModel.model.traverse((child) => {
      if (isBodyAccessoryPart(child)) child.visible = this.bodyVisible;
      const mesh = child as THREE.SkinnedMesh;
      if (!mesh.isSkinnedMesh) return;
      if (headPivot && this.isDescendantOf(child, headPivot)) return;

      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const material of materials) material.visible = this.bodyVisible;
    });
  }

  private isDescendantOf(child: THREE.Object3D, ancestor: THREE.Object3D) {
    let current: THREE.Object3D | null = child;
    while (current) {
      if (current === ancestor) return true;
      current = current.parent;
    }
    return false;
  }

  setBackground(background: Partial<AvatarBackground>) {
    this.background = {
      ...this.background,
      ...background,
    };

    const clearColor = new THREE.Color(this.background.color);
    this.scene.background = this.background.transparent
      ? null
      : clearColor;
    this.renderer.setClearColor(clearColor, this.background.transparent ? 0 : 1);
  }

  setTransparentBackground(enabled: boolean) {
    this.setBackground({ transparent: enabled });
  }

  setBackgroundColor(color: string) {
    this.setBackground({ color });
  }

  resetCameraView() {
    // Look at the framed model's center from `framedDistance` away, straight on
    // with a slight downward tilt. Both are set by frameModel(); defaults give
    // the pre-framing view used before any model loads.
    this.userAdjustedView = false;
    const direction = new THREE.Vector3(0, 0.05, 1).normalize();
    this.camera.position
      .copy(this.framedTarget)
      .addScaledVector(direction, this.framedDistance);
    this.controls.target.copy(this.framedTarget);
    this.controls.update();
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const width = Math.max(1, Math.floor(rect.width));
    const height = Math.max(1, Math.floor(rect.height));

    if (width === this.lastViewWidth && height === this.lastViewHeight) return;
    this.lastViewWidth = width;
    this.lastViewHeight = height;

    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();

    // Re-fit on aspect change so the model stays centered and fully in frame
    // at any window shape, not just the square it first loaded into.
    if (this.hasFraming) this.applyFraming();
  }

  private frameModel(model: THREE.Object3D, preserveView = false) {
    // Frame by moving the camera, NOT by rescaling the model. The FFL body rig
    // is authored in a native ~100-unit space and the head is attached via the
    // skeleton's own world-matrix management (which assumes body world scale
    // 1.0); rescaling the root shrinks the body but not the head, producing a
    // giant head. Fitting via camera distance is scale-agnostic.
    model.rotation.set(0, 0, 0);
    const box = computeVisualBox(model);
    // Update the rig first so the head has its scaled neck attachment, then
    // exclude the hidden torso and legs from the camera bounds.
    if (!this.bodyVisible && this.headRoot) box.setFromObject(this.headRoot, true);
    box.getCenter(this.modelCenter);
    box.getSize(this.modelSize);
    this.hasFraming = true;
    // A freshly loaded model always gets the fitted default view.
    if (!preserveView) this.userAdjustedView = false;
    this.applyFraming();

    return {
      center: this.modelCenter.toArray() as [number, number, number],
      size: this.modelSize.toArray() as [number, number, number],
      scale: 1,
    };
  }

  /**
   * Position the camera to fit the cached model bounds in the current viewport.
   * Fits BOTH axes â€” vertical straight from the camera FOV, horizontal via the
   * aspect-derived horizontal FOV â€” and takes the larger distance, so the whole
   * body stays fully visible and centered whether the window is wide or tall.
   */
  private applyFraming() {
    const size = this.modelSize;
    const vFov = THREE.MathUtils.degToRad(this.camera.fov);
    const tanV = Math.tan(vFov / 2);
    const aspect = this.camera.aspect || 1;

    const fitHeight = size.y / 2 / tanV;
    const fitWidth = size.x / 2 / (tanV * aspect);
    const distance = Math.max(fitHeight, fitWidth, 0.01) * FRAME_FIT_MARGIN;

    this.framedTarget.set(
      this.modelCenter.x,
      this.modelCenter.y + size.y * (FRAME_VERTICAL_FOCUS - 0.5),
      this.modelCenter.z,
    );
    this.framedDistance = distance;

    // Clip planes and orbit limits scaled to the model so nothing gets culled.
    this.camera.near = distance / 100;
    this.camera.far = distance * 100;
    this.camera.updateProjectionMatrix();
    this.controls.minDistance = distance * 0.3;
    this.controls.maxDistance = distance * 3;

    // Keep the user's orbit/zoom across canvas-shape changes (e.g. entering
    // isolate mode); only snap to the fitted view while they are
    // still on the default framing.
    if (!this.userAdjustedView) this.resetCameraView();
  }

  private disposeCurrentModel() {
    if (this.charModel) {
      if (this.bodyModel) {
        // The head is a child of the body, so removing the body root detaches
        // both. Dispose the head (CharModel) and the body GLB separately.
        this.modelRoot.remove(this.bodyModel.model);
        this.charModel.dispose();
        this.disposeBodyModelFn?.(this.bodyModel.model);
        this.bodyModel.mixer.uncacheRoot(this.bodyModel.model);
        this.bodyModel = null;
      } else {
        this.modelRoot.remove(this.charModel.meshes);
        this.charModel.dispose();
      }
      this.charModel = null;
      this.builtShadingStyle = null;
      this.loadedMii = null;
      this.currentModel = null;
      this.wardrobe = null;
      this.headRoot = null;
      this.arms?.dispose();
      this.arms = undefined;
      this.upperBodyFollow = null;
      this.disposeBodyModelFn = null;
      return;
    }
  }

  private animate = () => {
    const now = performance.now();
    const dt = Math.min((now - this.lastPoseAt) / 1000, 0.1);
    this.applyHeadPose(dt);
    if (this.bodyVisible) this.arms?.update(dt);
    this.lastPoseAt = now;
    this.renderFrameCount += 1;

    if (now - this.lastRenderFpsAt >= 1000) {
      this.callbacks.onRenderFps?.(
        (this.renderFrameCount * 1000) / (now - this.lastRenderFpsAt),
      );
      this.renderFrameCount = 0;
      this.lastRenderFpsAt = now;
    }

    this.resize();
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    requestAnimationFrame(this.animate);
  };
}

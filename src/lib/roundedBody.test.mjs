import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { createBodyModelLoader } from "./bodyModel";
import { buildRoundedBody } from "./roundedBody";

describe("rounded body on the bundled editor rigs", () => {
  it.each(["male", "female"])("skins the %s variant without changing the template", async gender => {
    const data = readFileSync(new URL("../../public/body/" + gender + ".glb", import.meta.url));
    const { scene, animations } = await createBodyModelLoader().parseAsync(Uint8Array.from(data).buffer, "");
    const model = clone(scene);
    const { skin, shirt, pants, shoes } = buildRoundedBody(model, gender === "female");
    expect(scene.getObjectsByProperty("type", "SkinnedMesh")).toHaveLength(2);
    expect(model.getObjectsByProperty("type", "SkinnedMesh")).toHaveLength(4);
    expect(model.getObjectByName("head")).toBeDefined();
    const skeleton = skin.skeleton;
    for (const mesh of [skin, shirt, pants, shoes]) {
      expect(mesh.skeleton).toBe(skeleton);
      const { skinWeight, skinIndex } = mesh.geometry.attributes;
      let error = 0;
      for (let i = 0; i < skinWeight.count; i++) {
        error = Math.max(error, Math.abs(skinWeight.getX(i) + skinWeight.getY(i) - 1));
      }
      expect(error).toBeLessThan(1e-6);
      expect(Math.max(...skinIndex.array)).toBeLessThan(skeleton.bones.length);
    }
    const mixer = new THREE.AnimationMixer(model);
    const point = new THREE.Vector3();
    const samples = [];
    for (const clip of animations) {
      mixer.stopAllAction();
      mixer.clipAction(clip).play();
      mixer.setTime(clip.duration / 2);
      model.updateMatrixWorld(true);
      skeleton.update();
      skin.getVertexPosition(100, point);
      expect(Number.isFinite(point.length())).toBe(true);
      samples.push(point.clone());
    }
    expect(samples.some(p => p.distanceTo(samples[0]) > 1)).toBe(true);
  });
});

import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import * as THREE from "three";
import { createBodyModelLoader, computeVisualBox } from "./bodyModel";
import { createBodyWardrobe, parseBodyStyle } from "./bodyStyle";

it("defaults legacy and invalid preferences to Classic", () => {
  expect(parseBodyStyle(null)).toBe("classic");
  expect(parseBodyStyle("unknown")).toBe("classic");
  expect(parseBodyStyle("plaza")).toBe("plaza");
});

it.each(["male", "female"])("keeps the %s rig animated across body styles", async variant => {
  const bytes = readFileSync(`public/body/${variant}.glb`);
  const { scene, animations } = await createBodyModelLoader().parseAsync(
    Uint8Array.from(bytes).buffer, "",
  );
  const change = createBodyWardrobe(scene, variant === "female");
  const meshes = [];
  scene.traverse(node => { if (node.isSkinnedMesh) meshes.push(node); });
  const originals = meshes.map(mesh => mesh.geometry);
  const mixer = new THREE.AnimationMixer(scene);
  const arm = scene.getObjectByName("arm_l1");
  const head = scene.getObjectByName("head");
  const poses = animations.filter(clip => clip.name.startsWith("Pose."));
  expect(poses).toHaveLength(14);
  for (const style of ["city", "plaza"]) {
    change(style);
    for (const mesh of meshes) {
      const { skinWeight, skinIndex } = mesh.geometry.attributes;
      const weights = new THREE.Vector4();
      for (let i = 0; i < skinWeight.count; i++) {
        weights.fromBufferAttribute(skinWeight, i);
        if (Math.abs(weights.manhattanLength() - 1) > 1e-6) throw Error("Invalid skin weights");
      }
      expect(Math.max(...skinIndex.array)).toBeLessThan(mesh.skeleton.bones.length);
    }
    const angles = new Set();
    for (const clip of poses) {
      mixer.stopAllAction();
      mixer.clipAction(clip).play();
      mixer.update(clip.duration / 2);
      angles.add(arm.quaternion.toArray().join());
      const box = computeVisualBox(scene);
      expect(Number.isFinite(box.getSize(new THREE.Vector3()).length())).toBe(true);
      expect(box.isEmpty()).toBe(false);
    }
    expect(angles.size).toBeGreaterThan(1);
    expect(scene.getObjectByName("head")).toBe(head);
    expect(scene.getObjectByName("arm_l1")).toBe(arm);
  }
  change("classic");
  meshes.forEach((mesh, i) => expect(mesh.geometry).toBe(originals[i]));
});

it("measures hidden bodies with the scaled matrices sent to the shader", () => {
  const joint = new THREE.Bone();
  const mesh = new THREE.SkinnedMesh(new THREE.BufferGeometry());
  mesh.add(joint);
  mesh.bind(new THREE.Skeleton([joint]));
  mesh.visible = false;
  mesh.geometry.setAttribute("position", new THREE.Float32BufferAttribute([1, 2, 3], 3));
  mesh.geometry.setAttribute("skinWeight", new THREE.Float32BufferAttribute([1, 0, 0, 0], 4));
  mesh.geometry.setAttribute("skinIndex", new THREE.Uint16BufferAttribute([0, 0, 0, 0], 4));
  mesh.skeleton.update = () => {
    new THREE.Matrix4().makeScale(2, 3, 4).toArray(mesh.skeleton.boneMatrices);
  };
  expect(computeVisualBox(mesh).max.toArray()).toEqual([2, 6, 12]);
});

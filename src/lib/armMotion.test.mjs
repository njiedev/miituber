import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { AnimationMixer, Object3D, Quaternion, Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { ArmMotion } from "./armMotion";
import { UpperBodyFollow } from "./upperBodyFollow";

async function rig(name) {
  const bytes = await readFile(`public/body/${name}.glb`);
  const { scene, animations } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), "");
  const mixer = new AnimationMixer(scene);
  mixer.clipAction(animations.find(c => c.name === "Wait")).play();
  mixer.update(0);
  const bone = name => scene.getObjectByName(name);
  return { arms: new ArmMotion(scene, animations), bone, animations };
}

describe.each(["male", "female"])("%s body", name => {
  it("plays every pose without overwriting the torso, head or bone lengths", async () => {
    const { arms, bone, animations } = await rig(name);
    const joints = ["arm_l1", "arm_l2", "arm_r1", "arm_r2"].map(bone);
    const rest = joints.map(j => j.quaternion.clone().normalize());
    const lengths = joints.map(j => j.position.length());
    const neck = bone("head").quaternion.clone();
    const clips = animations.filter(c => c.name.startsWith("Pose."));
    expect(clips).toHaveLength(14);
    for (const clip of clips) {
      expect(arms.play(clip.name)).toBe(true);
      let peak = 0;
      for (let frame = 0; frame < clip.duration * 60 + 65; frame++) {
        const chest = bone("chest");
        chest.rotation.y = Math.sin(frame / 15) * 0.24;
        const expected = chest.quaternion.clone();
        arms.update(1 / 60);
        if (!chest.quaternion.equals(expected)) throw Error("Chest changed");
        joints.forEach((j, i) => { peak = Math.max(peak, j.quaternion.angleTo(rest[i])); });
      }
      expect(peak).toBeGreaterThan(0.05);
      expect(bone("head").quaternion.equals(neck)).toBe(true);
      expect(joints.map(j => j.position.length())).toEqual(lengths);
      joints.forEach((j, i) => expect(j.quaternion.angleTo(rest[i])).toBeLessThan(0.001));
    }
    arms.dispose();
  });

  it("resets an interrupted manual gesture and rejects a missing clip", async () => {
    const { arms, bone } = await rig(name);
    const rest = bone("arm_r1").quaternion.clone().normalize();
    expect(arms.play("Pose.02")).toBe(true);
    for (let frame = 0; frame < 20; frame++) arms.update(1/60);
    expect(arms.play("Pose.03")).toBe(true);
    arms.update(1/60);
    arms.reset();
    expect(arms.play("NotAPose")).toBe(false);
    for (let frame = 0; frame < 10; frame++) arms.update(1/60);
    expect(bone("arm_r1").quaternion.angleTo(rest)).toBeLessThan(0.001);
    arms.dispose();
  });
});

it("sways at rest, yields to tracked yaw, compensates the head and resets when hidden", () => {
  const chest = new Object3D(), neck = new Object3D(), head = new Object3D();
  chest.add(neck);
  neck.add(head);
  const follow = new UpperBodyFollow(chest, neck, head);
  const rotation = { yaw: 20, pitch: 0, roll: 0 };
  const expected = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 9);
  for (let i = 0; i < 60; i++) follow.update(rotation, 0, false, 1 / 60, 100, true);
  expect(chest.rotation.y).toBeGreaterThan(0.02);
  expect(head.getWorldQuaternion(new Quaternion()).angleTo(expected)).toBeLessThan(0.001);
  for (let i = 0; i < 120; i++) follow.update(rotation, 20, true, 1 / 60, 100, true);
  expect(chest.rotation.y).toBeCloseTo(Math.PI / 36, 4);
  expect(head.getWorldQuaternion(new Quaternion()).angleTo(expected)).toBeLessThan(0.001);
  follow.update(rotation, 20, false, 0, 100, false);
  expect(chest.rotation.y).toBeCloseTo(0);
});

it("maps both Miitomo arms and plays a static Creator pose", async () => {
  const { animations } = await rig("male");
  const model = new Object3D();
  for (const side of ["L", "R"]) {
    let parent = model;
    for (const name of ["Arm_1_", "Arm_2_", "Wrist_"]) {
      const joint = new Object3D();
      joint.name = name + side;
      joint.position.x = 1;
      parent.add(joint);
      parent = joint;
    }
  }
  const clip = animations.find(a => a.name === "Pose.03").clone();
  for (const track of clip.tracks) track.name = track.name.replace("arm_l1.", "Arm_1_L.");
  clip.duration = 0.016;
  const arms = new ArmMotion(model, [clip]);
  expect(arms.poses).toEqual(["Pose.03"]);
  expect(arms.play("Pose.03")).toBe(true);
  for (let i = 0; i < 35; i++) arms.update(1 / 60);
  expect(model.getObjectByName("Arm_1_L").quaternion.angleTo(new Quaternion())).toBeGreaterThan(0.01);
  arms.reset();
  expect(model.getObjectByName("Arm_1_L").quaternion.angleTo(new Quaternion())).toBeLessThan(0.001);
});

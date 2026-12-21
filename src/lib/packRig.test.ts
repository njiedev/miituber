import { garments, hasOutfit } from "./wardrobe";
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { attachPackHead, garmentNames, scalePackRig } from "./packRig";
import { importBodyPack } from "./bodyPack";
import { dyeMatrix, wardrobeColors } from "./outfitMaps";
import { UpperBodyFollow } from "./upperBodyFollow";
import { preparePackMotion } from "./packMotion";

describe("included body models", () => {
  it("preserves non-unit pack keys and spherical interpolation at small angles", () => {
    const bone = new THREE.Bone();
    const track = new THREE.QuaternionKeyframeTrack(".quaternion", [0, 1],
      [0, 0, 0, .99999, 0, 0, .02, .9998]);
    const clip = new THREE.AnimationClip("pose", 1, [track]);
    preparePackMotion(clip);
    const mixer = new THREE.AnimationMixer(bone);
    mixer.clipAction(clip).play();
    mixer.update(0);
    expect(bone.quaternion.w).toBe(track.values[3]);
    mixer.setTime(.5);
    const weight = 1 / Math.sqrt(2 + 2 * track.values[3] * track.values[7]);
    expect(bone.quaternion.z).toBeCloseTo(track.values[6] * weight, 12);
    expect(bone.quaternion.w).toBeCloseTo((track.values[3] + track.values[7]) * weight, 12);
  });

  it("removes neck shear before applying the local head turn", () => {
    const model = new THREE.Group(), neck = new THREE.Bone(), pivot = new THREE.Group();
    model.scale.setScalar(7);
    neck.name = "head";
    model.add(neck);
    neck.quaternion.set(.23, .35, -.17, .89);
    neck.scale.set(.85, 1.15, .85);
    attachPackHead(model, pivot, "switch");
    const head = new THREE.Group();
    pivot.add(head);
    head.rotation.y = .35;
    model.updateMatrixWorld(true);
    const q = new THREE.Quaternion();
    neck.matrixWorld.decompose(new THREE.Vector3(), q, new THREE.Vector3());
    const expected = new THREE.Matrix4().compose(new THREE.Vector3(0, .1, 0), q, new THREE.Vector3(1, 1, 1))
      .multiply(head.matrix);
    expected.elements.forEach((value, i) => expect(head.matrixWorld.elements[i]).toBeCloseTo(value, 12));
  });

  it("rejects even a correctly sized unrecognized archive before parsing", async () => {
    const body = new File([new Uint8Array(7170393)], "body.zip");
    const masks = new File([new Uint8Array(4234890)], "clothes.zip");
    await expect(importBodyPack([body, masks])).rejects.toThrow("Unsupported body pack");
  });

  it("keeps variant meshes separate and uses the base pair for unknown outfits", () => {
    expect(garmentNames(false, 4)).not.toContain("SkirtLong");
    expect(garmentNames(true, 4)).toContain("SkirtLong");
    expect(garmentNames(true, 7)).toEqual(["OverallsShirt", "OverallsArms"]);
    expect(garmentNames(false, 7)).toContain("PantsC");
    expect(garmentNames(false, 254)).toEqual([]);
  });

  it("selects zero-based alternates, overlays, and literal filenames", () => {
    expect(garmentNames(false, 0, 0)).toEqual(["ShirtNormal", "Shorts"]);
    expect(garmentNames(true, 5, 0)).toContain("ShirtShortsleeveIn");
    expect(garments(false, 1, 2).map(p => p.mask)).toContain("StudioShortsleeveArmsUndershirt.webp");
    expect(garments(false, 26)[0].mask).toBe("PrisonShirt.webp");
    expect(garments(true, 41)[0].untinted).toBe(true);
    expect(garments(false, 47, 2).map(p => p.overlay)).toContain("StudioHoodie2TopAltO.webp");
    expect(hasOutfit(7, 0)).toBe(false);
    expect(garments(false, 7, 0)).toEqual(garments(false, 7));
    expect(hasOutfit(56)).toBe(false);
  });

  it("resolves each supported outfit to unique meshes for both rigs", () => {
    let count = 0;
    for (let id = 0; id < 56; id++) {
      for (const variant of [undefined, 0, 1, 2, 3]) {
        if (variant !== undefined && !hasOutfit(id, variant)) continue;
        count++;
        for (const female of [false, true]) {
          const names = garmentNames(female, id, variant);
          expect(names.length).toBeGreaterThan(0);
          expect(new Set(names).size).toBe(names.length);
        }
      }
    }
    expect(count).toBe(85);
  });

  it("assigns RGB to shirt, shoes and pants in shader column order", () => {
    const colors = { shirt: new THREE.Color(.2,.3,.4), shoes: new THREE.Color(.1,.5,.7),
      pants: new THREE.Color(.6,.8,.9), skin: new THREE.Color() };
    expect(dyeMatrix(colors).elements).toEqual([.2,.3,.4, .1,.5,.7, .6,.8,.9]);
    expect(dyeMatrix(colors, true).equals(new THREE.Matrix3())).toBe(true);
  });

  it("resolves reserved and missing wardrobe colors without converting display RGB", () => {
    const colors = { shirt: new THREE.Color(), shoes: new THREE.Color(.8, .6, .4),
      pants: new THREE.Color(), skin: new THREE.Color() };
    const favorite = new THREE.Color(.1, .2, .3);
    const base = { hatType: 0, hatColor: null, shirt: 7, pants: 22, shoes: 91 };
    const dyes = wardrobeColors(colors, favorite, base);
    expect(dyes.shirt).toBe(favorite);
    expect(dyes.shoes).toBe(colors.shoes);
    expect(dyes.pants.toArray()).toEqual([64/255, 70/255, 78/255]);
    const gold = { ...base, pantsStatus: "special" as const };
    expect(wardrobeColors(colors, favorite, gold).pants.toArray()).toEqual([192/255, 160/255, 48/255]);
    expect(wardrobeColors(colors, favorite, { ...gold, outfit: 53 }).pants.toArray()).toEqual([1, 1, 1]);
    expect(wardrobeColors(colors, favorite, { ...gold, pants: 8 }).pants).toBe(colors.pants);
  });

  it.each([.5, 1.26])("keeps the Miitomo neck upright and compensates yaw at height %s", y => {
    const model = new THREE.Group();
    const root = new THREE.Bone(), chest = new THREE.Bone(), neck = new THREE.Bone();
    root.name = "Skl_Root";
    chest.name = "Spine_2";
    neck.name = "Head";
    model.add(root);
    root.add(chest);
    chest.add(neck);
    root.rotation.z = Math.PI/2;
    root.position.y = 6;
    neck.position.x = 4;
    const scale = { x: .75, y, z: .75 };
    scalePackRig(model, "miitomo", scale);
    const pivot = new THREE.Group(), head = new THREE.Group();
    pivot.add(head);
    attachPackHead(model, pivot, "miitomo");
    const world = () => head.getWorldQuaternion(new THREE.Quaternion());
    expect(world().angleTo(new THREE.Quaternion())).toBeLessThan(1e-6);
    expect(head.getWorldPosition(new THREE.Vector3()).y).toBeCloseTo(10*y + (.75-y)*.6 + .05/7);
    expect(head.getWorldScale(new THREE.Vector3()).x).toBeCloseTo(1/7);
    neck.scale.set(.98, 1.02, 1.01);
    for (const axis of head.getWorldScale(new THREE.Vector3()).toArray()) {
      expect(axis).toBeCloseTo(1/7, 8);
    }
    const follow = new UpperBodyFollow(chest, pivot, head);
    const zero = { pitch: 0, yaw: 0, roll: 0 };
    follow.update(zero, 44, true, 1);
    expect(Math.abs(chest.quaternion.x)).toBeGreaterThan(.05);
    expect(world().angleTo(new THREE.Quaternion())).toBeLessThan(1e-6);
    chest.rotation.z = .35;
    const clip = chest.quaternion.clone();
    follow.update(zero, -44, true, 1);
    follow.update(zero, 0, false, 1);
    expect(chest.quaternion.angleTo(clip)).toBeLessThan(1e-6);
  });
});

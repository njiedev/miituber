import { expect, it } from "vitest";
import { Object3D, Quaternion } from "three";
import { idleStrength, UpperBodyFollow } from "./upperBodyFollow";

function rig() {
  const chest = new Object3D(), neck = new Object3D(), head = new Object3D();
  chest.add(neck);
  neck.add(head);
  const follow = new UpperBodyFollow(chest, neck, head);
  return (level: number, yaw = 0) => {
    follow.update({ pitch: 0, roll: 0, yaw: 0 }, yaw, false, 1 / 60, 100, level);
    expect(head.getWorldQuaternion(new Quaternion()).angleTo(new Quaternion())).toBeLessThan(1e-6);
    return chest.quaternion.angleTo(new Quaternion());
  };
}

it("leaves old profiles still and ignores invalid idle settings", () => {
  for (const x of [undefined, null, true, "1", 3, -1, NaN]) expect(idleStrength(x)).toBe(0);
  expect(rig()(0)).toBe(0);
});

it("scales the chest without rotating the head and resets immediately", () => {
  const values = [0.5, 1, 2].map(level => {
    const tick = rig();
    let max = 0;
    for (let i = 0; i < 420; i++) max = Math.max(max, tick(idleStrength(level)));
    expect(tick(0)).toBe(0);
    return max;
  });
  expect(values[1]).toBeGreaterThan(0.04);
  expect(values[2]).toBeCloseTo(values[1] * 2, 4);
  expect(values[0]).toBeCloseTo(values[1] / 2, 4);
});

it("fades while turned and returns at rest", () => {
  const tick = rig();
  for (let i = 0; i < 200; i++) tick(1);
  for (let i = 0; i < 60; i++) tick(1, 20);
  expect(tick(1, 20)).toBeLessThan(0.001);
  for (let i = 0; i < 140; i++) tick(1);
  expect(tick(1)).toBeGreaterThan(0.02);
});

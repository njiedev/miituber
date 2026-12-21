import { describe, expect, it } from "vitest";
import { irisCenter, shineOrigin, sameEyeImage } from "./eyeShine";
import { maskStyle } from "./shineMasks";
import { creatorMaskColor } from "./creatorColor";

describe("Creator expression masks", () => {
  it("ignores the sclera, outlines and transparent texels on closed eyes", () => {
    const data = new Uint8Array([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 0]);
    expect(irisCenter({ width: 3, height: 1, data })).toBeNull();
  });

  it("anchors highlights in UV space using iris coverage", () => {
    const data = new Uint8Array([
      0, 0, 0, 255, 0, 0, 0, 255,
      0, 0, 150, 255, 0, 0, 50, 255,
    ]);
    expect(irisCenter({ width: 2, height: 2, data })?.toArray()).toEqual([0.375, 0.75]);
  });

  it("uses the eye shape anchor and skips shapes with no highlight", () => {
    expect(shineOrigin(61)?.toArray()).toEqual([0.64, 0.43]);
    expect(shineOrigin(6)?.toArray()).toEqual([0.65, 0.41]);
    expect(shineOrigin(18)?.toArray()).toEqual([0.795, 0.43]);
    for (const id of [10, 13, 14, 21, 23, 26, 34, 47, 60]) expect(shineOrigin(id)).toBeNull();
  });

  it("uses unlifted black for the eye mask", () => {
    expect(creatorMaskColor(8).toArray()).toEqual([0, 0, 0]);
  });
});

describe("local eye shine masks", () => {
  it("recognizes the 14 numbered PNG slots only", () => {
    for (let style = 1; style <= 14; style++) expect(maskStyle(`eyeShine_${style}.PNG`)).toBe(style);
    for (const name of ["eyeShine_0.png", "eyeShine_15.png", "eyeShine_1.png.svg", "eyeShine_2xpng"]) {
      expect(maskStyle(name)).toBeNull();
    }
  });

  it("keeps the anchor on a cloned eye and detects a different shape", () => {
    const eye = { width: 1, height: 1, data: new Uint8Array([0, 0, 255, 255]) };
    const copy = { ...eye, data: eye.data.slice() };
    expect(sameEyeImage(eye, copy)).toBe(true);
    copy.data[2] = 0;
    expect(sameEyeImage(eye, copy)).toBe(false);
  });
});

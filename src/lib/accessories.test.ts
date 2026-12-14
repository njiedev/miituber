import { describe, expect, it } from "vitest";
import { HATS, hatUrl, modelFlagForAccessories } from "./accessories";

const FLAGS = { NORMAL: 1, HAT: 2, FACE_ONLY: 4 };

describe("accessories", () => {
  it("covers Mii Creator hat IDs 1-9", () => {
    expect(Object.keys(HATS).map(Number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(hatUrl(4)).toBe("/accessories/hat_4.glb");
  });

  it("picks the FFL head variant each hat needs", () => {
    expect(modelFlagForAccessories(null, FLAGS)).toBe(FLAGS.NORMAL);
    expect(modelFlagForAccessories({ hatType: 1, hatColor: null }, FLAGS)).toBe(FLAGS.HAT);
    expect(modelFlagForAccessories({ hatType: 6, hatColor: null }, FLAGS)).toBe(FLAGS.NORMAL);
    expect(modelFlagForAccessories({ hatType: 8, hatColor: 2 }, FLAGS)).toBe(FLAGS.FACE_ONLY);
  });
});

import { HAT_CATALOG } from "./miicCatalog";
import { describe, expect, it } from "vitest";
import { Color } from "three";
import type { CharModel } from "ffl.js";
import { localHat, updateHatPack } from "./hatPack";
import { HATS, hatInfo, hatTint, bandTint, hatUrl, modelFlagForAccessories } from "./accessories";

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

describe("modern Creator hats", () => {
  it("keeps the modern pot and legacy hijab separate", () => {
    const legacy = { hatType: 8, hatColor: null };
    const modern = { ...legacy, modernCreator: true } as const;
    expect(hatInfo(legacy).name).toBe("Hijab");
    expect(hatInfo(modern).name).toBe("Pot");
    expect(modelFlagForAccessories(modern, FLAGS)).toBe(FLAGS.HAT);
    expect(modelFlagForAccessories(legacy, FLAGS)).toBe(FLAGS.FACE_ONLY);
  });

  it("uses Creator blue for both inherited and selected favorites, below common colors", () => {
    const model = { charInfo: { favoriteColor: 5 }, favoriteColor: new Color(10/255, 72/255, 180/255) } as CharModel;
    const item = { modernCreator: true, hatType: 1, hatColor: null } as const;
    expect(hatTint(model, item).b).toBeCloseTo(188/255);
    expect(hatTint(model, { ...item, hatColor: 5 }).b).toBeCloseTo(188/255);
    expect(hatTint(model, { ...item, hatCommonColor: 8 }).b).toBeCloseTo(0.06);
    expect(hatTint(model, { ...item, modernCreator: undefined }).b).toBeCloseTo(180/255);
  });

  it("restores favorite RGB bytes only for native modern Wii U hats", () => {
    const model = { charInfo: { favoriteColor: 3 }, favoriteColor: new Color(.471, .824, .125) } as CharModel;
    const item = { modernCreator: true, hatType: 1, hatColor: null } as const;
    expect(hatTint(model, item, true).toArray()).toEqual([120 / 255, 210 / 255, 32 / 255]);
    expect(hatTint(model, item).toArray()).toEqual([.471, .824, .125]);
    expect(hatTint(model, { ...item, modernCreator: undefined }, true)).toEqual(model.favoriteColor);
  });

  it("darkens missing bands without mutating the primary", () => {
    const primary = new Color(0.5, 0.5, 0.5);
    expect(bandTint(primary).r).toBeCloseTo(0.35);
    expect(bandTint(primary, 8).r).toBeCloseTo(0.05);
    expect(primary.r).toBe(0.5);
  });

  it("keeps ordinary hair when a modern model is unavailable", () => {
    for (let hatType = 10; hatType <= 53; hatType++) {
      const item = { hatType, hatColor: null, modernCreator: true } as const;
      const fallback = HAT_CATALOG[hatType - 1];
      if (fallback) {
        expect(hatInfo(item).name).toBe(fallback.label);
        expect(modelFlagForAccessories(item, FLAGS)).toBe(fallback.head === "hat" ? FLAGS.HAT : FLAGS.NORMAL);
        continue;
      }
      expect(hatInfo(item)).toBeUndefined();
      expect(modelFlagForAccessories(item, FLAGS)).toBe(FLAGS.NORMAL);
    }
  });

  it.each(["hat_10.glb", "hat_01.glb", "../hat_01.glb", "hat_53.glb", "Test579.glb", "hat-model-info.json"])("rejects unverified %s before refresh", async name => {
    let called = false;
    const file = new File(["invalid"], name);
    await expect(updateHatPack([file], async () => { called = true; })).rejects.toThrow();
    expect(called).toBe(false);
    expect(localHat(1)).toBeUndefined();
  });
});

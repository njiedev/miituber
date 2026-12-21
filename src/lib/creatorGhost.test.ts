import { afterEach, describe, expect, it, vi } from "vitest";
import { BufferGeometry, Color, Group, Int8BufferAttribute, Mesh } from "three";
import type { CharModel, FFL } from "ffl.js";
import { createGhostHead, ghostFavorite, useCreatorGhost } from "./creatorGhost";
import { loadShadingMaterials } from "./shadingStyle";

describe("experimental Creator lighting", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("requires a modern ghost and an explicit opt-in", () => {
    const record = { modernCreator: true, ghost: true, hatType: 0, hatColor: null } as const;
    const getItem = vi.fn().mockReturnValue(null);
    vi.stubGlobal("localStorage", { getItem });
    expect(useCreatorGhost(record)).toBe(false);
    getItem.mockReturnValue("true");
    expect(useCreatorGhost(record)).toBe(true);
    expect(useCreatorGhost({ ...record, modernCreator: undefined })).toBe(false);
    expect(useCreatorGhost({ ...record, ghost: undefined })).toBe(false);
  });

  it("keeps the standard texture bake and restores the selected style", async () => {
    const standard = await loadShadingMaterials("wiiu");
    const ghost = await loadShadingMaterials("toon", true);
    expect(ghost.material).toBe((await loadShadingMaterials("miitomo")).material);
    expect(ghost.textureMaterial).toBe(standard.material);
    expect((await loadShadingMaterials("toon")).toon).toBeDefined();
  });

  it("unpacks signed normals and restores FFL on success and failure", () => {
    const toggle = vi.fn();
    const context = { module: { _FFLSetNormalIsSnorm8_8_8_8: toggle } } as unknown as FFL;
    const geo = new BufferGeometry();
    const word = 3 | ((-4 & 1023) << 10);
    geo.setAttribute("normal", new Int8BufferAttribute([word, word >> 8, word >> 16, 0], 4, true));
    const meshes = new Group().add(new Mesh(geo));
    createGhostHead(context, () => ({ meshes }) as CharModel);
    expect(geo.attributes.normal.getX(0)).toBeCloseTo(.6);
    expect(geo.attributes.normal.getY(0)).toBeCloseTo(-.8);
    expect(() => createGhostHead(context, () => { throw Error("failed"); })).toThrow("failed");
    expect(toggle.mock.calls).toEqual([[false], [true], [false], [true]]);
  });

  it("leaves the model favorite unchanged", () => {
    const original = new Color(.039, .282, .706);
    expect(ghostFavorite(5, original).b).toBeCloseTo(188 / 255);
    expect(original.b).toBe(.706);
  });
});

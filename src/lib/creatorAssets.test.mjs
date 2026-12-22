import { readFile, readdir } from "node:fs/promises";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { unzipSync } from "three/examples/jsm/libs/fflate.module.js";
import { importBodyPack, packStyles, readMasks } from "./bodyPack";
import { ACCE_CATALOG, HAT_CATALOG } from "./miicCatalog";
import { loadCreatorAssets } from "./creatorAssets";
import { localHat, MODERN_HAT_COUNT } from "./hatPack";
import { bundledMaskCount, decodeMasks } from "./shineMasks";
import { garments, hasOutfit } from "./wardrobe";

// PNG decoding uses a real canvas in the Windows test. Check the file inventory here.
vi.mock("./shineMasks", async importOriginal => ({
  ...await importOriginal(),
  decodeMasks: vi.fn(async files => Object.fromEntries(files.map(file => [file.name, "mask"]))),
}));
afterEach(() => vi.unstubAllGlobals());

describe("bundled Creator assets", () => {
  it.each([
    ["hats", "hat", HAT_CATALOG],
    ["acce", "acce", ACCE_CATALOG],
  ])("ships valid models for %s", async (folder, prefix, catalog) => {
    const path = "public/accessories/" + folder;
    const files = (await readdir(path)).filter(file => file.endsWith(".glb"));
    expect(files.sort()).toEqual(
      Object.keys(catalog).map(id => prefix + "_" + id.padStart(2, "0") + ".glb").sort(),
    );
    for (const file of files) {
      const bytes = await readFile(path + "/" + file);
      expect(bytes.toString("ascii", 0, 4), file).toBe("glTF");
      expect(bytes.readUInt32LE(8), file).toBe(bytes.length);
    }
  });

  let archive;
  beforeAll(async () => {
    archive = await readFile("src/assets/creator.zip");
  });
  const eyes = Array.from({ length: 14 }, (_, i) => `eyeShine_${i + 1}.png`);

  it("includes all Creator files and both rigs for each body style", async () => {
    const files = unzipSync(archive);
    expect(Object.keys(files).sort()).toEqual([
      "body.zip", "clothes.zip", "hat-model-info.json",
      ...Array.from({ length: 53 }, (_, i) => "hat_" + String(i + 1).padStart(2, "0") + ".glb"),
      ...eyes,
    ].sort());
    const models = unzipSync(files["body.zip"]);
    expect(Object.keys(models)).toHaveLength(11);
    for (const style of Object.keys(packStyles)) {
      for (const prefix of ["miiBodyM_", "miiBodyF_"]) {
        expect(new TextDecoder().decode(models[prefix + style + ".glb"].subarray(0, 4))).toBe("glTF");
      }
    }
    expect(models["miiBodyAnim_miitomo.glb"]).toBeDefined();
  });

  it("loads all hats, eye shine masks and outfit textures", async () => {
    const fetchAsset = vi.fn(async () => new Response(archive));
    vi.stubGlobal("fetch", fetchAsset);
    expect(await loadCreatorAssets()).toBe(true);
    expect(fetchAsset).toHaveBeenCalledOnce();
    expect(fetchAsset.mock.calls[0][0]).toMatch(/^\/.*creator.*\.zip$/);
    expect(MODERN_HAT_COUNT).toBe(53);
    for (let i = 1; i <= MODERN_HAT_COUNT; i++) expect(localHat(i).byteLength).toBeGreaterThan(0);
    expect(bundledMaskCount()).toBe(14);
    expect(decodeMasks.mock.calls[0][0].map(file => file.name).sort()).toEqual([...eyes].sort());
    await checkOutfitTextures();
  });

  it("rejects missing or damaged resources before unpacking", async () => {
    vi.stubGlobal("fetch", async () => new Response(null, { status: 404 }));
    await expect(loadCreatorAssets()).rejects.toThrow("Cannot read bundled Creator assets");
    vi.stubGlobal("fetch", async () => new Response("broken"));
    await expect(loadCreatorAssets()).rejects.toThrow("Unexpected bundled Creator assets");
    await expect(importBodyPack([])).rejects.toThrow("Unsupported body pack");
  });
});

async function checkOutfitTextures() {
  const names = new Set();
  let alternates = 0;
  for (let id = 0; id < 56; id++) {
    expect(hasOutfit(id)).toBe(true);
    const variants = [undefined];
    for (let i = 0; i < 255; i++) if (hasOutfit(id, i)) variants.push(i);
    alternates += variants.length - 1;
    for (const variant of variants) for (const female of [false, true]) {
      for (const part of garments(female, id, variant)) {
        names.add(part.mask);
        if (part.overlay) names.add(part.overlay);
      }
    }
  }
  expect(alternates).toBe(29);
  const textures = await readMasks([...names]);
  expect(Object.keys(textures).sort()).toEqual([...names].sort());
}

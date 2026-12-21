import { readFile, readdir } from "node:fs/promises";
import { afterEach, describe, expect, it, vi } from "vitest";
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
  it("ships a model for every supported built-in hat and accessory", async () => {
    for (const [folder, prefix, catalog] of [
      ["hats", "hat", HAT_CATALOG],
      ["acce", "acce", ACCE_CATALOG],
    ]) {
      const path = "public/accessories/" + folder;
      const files = await readdir(path);
      expect(files.filter(f => f.endsWith(".glb")).sort()).toEqual(
        Object.keys(catalog).map(id => prefix + "_" + id.padStart(2, "0") + ".glb").sort(),
      );
      for (const file of files.filter(f => f.endsWith(".glb"))) {
        const bytes = await readFile(path + "/" + file);
        expect(bytes.toString("ascii", 0, 4)).toBe("glTF");
        expect(bytes.readUInt32LE(8)).toBe(bytes.length);
      }
    }
  });

  it("uses the built-in catalog without a download in standard builds", async () => {
    const fetchAsset = vi.fn();
    vi.stubGlobal("fetch", fetchAsset);
    expect(await loadCreatorAssets(null)).toBe(false);
    expect(fetchAsset).not.toHaveBeenCalled();
  });

  const archive = process.env.MIITUBER_CREATOR_ARCHIVE;
  if (archive) it("loads every model and wardrobe texture in the private comparison archive", async () => {
    const data = await readFile(archive);
    const fetchAsset = vi.fn(async () => new Response(data));
    vi.stubGlobal("fetch", fetchAsset);
    expect(await loadCreatorAssets("/assets/creator-assets.zip")).toBe(true);
    expect(fetchAsset).toHaveBeenCalledOnce();
    expect(fetchAsset.mock.calls[0][0]).toContain("creator-assets");
    const files = unzipSync(data);
    const models = unzipSync(files["body.zip"]);
    expect(Object.keys(models)).toHaveLength(11);
    for (const style of Object.keys(packStyles)) {
      for (const prefix of ["miiBodyM_", "miiBodyF_"]) {
        expect(new TextDecoder().decode(models[prefix + style + ".glb"].subarray(0, 4))).toBe("glTF");
      }
    }
    expect(models["miiBodyAnim_miitomo.glb"]).toBeDefined();
    expect(MODERN_HAT_COUNT).toBe(53);
    for (let i = 1; i <= MODERN_HAT_COUNT; i++) expect(localHat(i).byteLength).toBeGreaterThan(0);
    expect(bundledMaskCount()).toBe(14);
    const eyes = decodeMasks.mock.calls[0][0].map(file => file.name);
    for (let i = 1; i <= 14; i++) expect(eyes).toContain("eyeShine_" + i + ".png");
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
  });

  it("rejects missing or damaged resources before unpacking", async () => {
    vi.stubGlobal("fetch", async () => new Response(null, { status: 404 }));
    await expect(loadCreatorAssets("/assets/creator-assets.zip")).rejects.toThrow("Cannot read bundled Creator assets");
    vi.stubGlobal("fetch", async () => new Response("broken"));
    await expect(loadCreatorAssets("/assets/creator-assets.zip")).rejects.toThrow("Unexpected bundled Creator assets");
    await expect(importBodyPack([])).rejects.toThrow("Unsupported body pack");
  });
});

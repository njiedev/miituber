import { describe, expect, it, vi } from "vitest";
import { BufferGeometry, Float32BufferAttribute, Int8BufferAttribute, Mesh } from "three";
import { FFLModulateType as Part, type CharModel, type FFL } from "ffl.js";
import { createToonHead, toonNormal, ToonHead } from "./toonHead";
import { DEFAULT_SHADING_STYLE, loadShadingMaterials } from "./shadingStyle";

describe("Toon head", () => {
  it("keeps fallback body, texture and default lighting isolated", async () => {
    const toon = await loadShadingMaterials("toon");
    const standard = await loadShadingMaterials(DEFAULT_SHADING_STYLE);
    expect(DEFAULT_SHADING_STYLE).toBe("wiiu");
    expect(standard.toon).toBeUndefined();
    expect(toon.material).toBe(standard.material);
    expect(toon.textureMaterial).toBe(standard.textureMaterial);
    expect(toon.toon?.ToonHead).toBe(ToonHead);
  });

  it("keeps native positions and decodes signed directions only on opt-in", () => {
    const toggle = vi.fn();
    const ffl = { module: { _FFLSetNormalIsSnorm8_8_8_8: toggle } } as unknown as FFL;
    for (const native of [false, true]) {
      const geometry = new BufferGeometry();
      const word = (1024 - 300) | (400 << 10);
      geometry.setAttribute("normal", new Int8BufferAttribute(new Int8Array(new Uint32Array([word]).buffer), 4, true));
      geometry.setAttribute("position", new Float32BufferAttribute([1.0001, 0, 0], 3));
      const model = { meshes: { children: [new Mesh(geometry)] } } as unknown as CharModel;
      createToonHead(ffl, () => model, native);
      const normal = geometry.getAttribute("normal");
      expect(geometry.getAttribute("position").getX(0)).toBe(native ? Math.fround(1.0001) : 1);
      if (native) {
        expect(normal.itemSize).toBe(3);
        expect(normal.getX(0)).toBeCloseTo(-.6);
        expect(normal.getY(0)).toBeCloseTo(.8);
        expect(normal.getZ(0)).toBe(0);
      } else {
        expect(Array.from(normal.array)).toEqual([toonNormal(-300), toonNormal(400), toonNormal(0), 127]);
      }
    }
  });

  it("writes depth only on the native mask, leaving transparent glasses alone", () => {
    const ffl = { module: { _FFLSetNormalIsSnorm8_8_8_8: vi.fn() } } as unknown as FFL;
    for (const native of [false, true]) {
      const children = [Part.SHAPE_MASK, Part.SHAPE_GLASS].map(modulateType => {
        const geometry = new BufferGeometry();
        geometry.setAttribute("normal", new Int8BufferAttribute([0, 0, 0, 0], 4, true));
        return new Mesh(geometry, new ToonHead({ modulateType, transparent: true, depthWrite: false }));
      });
      createToonHead(ffl, () => ({ meshes: { children } }) as unknown as CharModel, native);
      expect(children.map(mesh => mesh.material.depthWrite)).toEqual([native, false]);
    }
  });

  it("maps the entire signed 10-bit range to signed bytes", () => {
    expect([-512, -334, -171, 0, 170, 385, 511].map(toonNormal)).toEqual([-128, -84, -44, -1, 42, 95, 127]);
  });

  it("restores normal decoding even if head construction fails", () => {
    const toggle = vi.fn();
    const ffl = { module: { _FFLSetNormalIsSnorm8_8_8_8: toggle } } as unknown as FFL;
    expect(() => createToonHead(ffl, () => { throw new Error("failed"); })).toThrow("failed");
    expect(toggle.mock.calls).toEqual([[false], [true]]);
  });
});

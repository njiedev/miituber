import { describe, expect, it } from "vitest";
import { BufferGeometry, Float32BufferAttribute } from "three";
import { alignMaskQuad } from "./creatorMask";

describe("Creator eye, brow and mouth sampling", () => {
  function quad() {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(new Float32Array(12), 3));
    geometry.setAttribute("uv", new Float32BufferAttribute([1, 0, 1, 1, 0, 1, 0, 0], 2));
    geometry.setIndex([2, 1, 3, 1, 3, 0]);
    return geometry;
  }

  it("changes only the FFL diagonal and leaves repeated draws stable", () => {
    const geometry = quad();
    const { position, uv } = geometry.attributes;
    alignMaskQuad(geometry);
    const index = geometry.index!;
    expect(Array.from(index.array)).toEqual([0, 1, 2, 0, 2, 3]);
    expect(geometry.attributes.position).toBe(position);
    expect(geometry.attributes.uv).toBe(uv);
    alignMaskQuad(geometry);
    expect(geometry.index).toBe(index);
  });

  it("leaves other primitives alone", () => {
    const geometry = quad();
    geometry.setIndex([0, 1, 2, 2, 1, 3]);
    const index = geometry.index;
    alignMaskQuad(geometry);
    expect(geometry.index).toBe(index);
    geometry.setIndex(null);
    alignMaskQuad(geometry);
    expect(geometry.index).toBeNull();
  });
});

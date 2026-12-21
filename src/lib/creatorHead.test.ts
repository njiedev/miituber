import { describe, expect, it } from "vitest";
import {
  BufferAttribute, BufferGeometry, Float16BufferAttribute, Float32BufferAttribute,
  InterleavedBuffer, InterleavedBufferAttribute, Mesh, Vector3,
} from "three";
import FFLShaderMaterial from "ffl.js/materials/FFLShaderMaterial.js";
import { creatorMaskTransform, prepareCreatorMesh, setNativeCreatorLight } from "./creatorHead";

describe("modern Creator Wii U heads", () => {
  it("sets the native light without mutating other materials", () => {
    const mesh = new Mesh(new BufferGeometry(), new FFLShaderMaterial({ modulateType: 4 }));
    const other = new FFLShaderMaterial({ modulateType: 4 });
    const initial = other.uniforms.u_light_dir.value.clone();
    setNativeCreatorLight(mesh);
    expect(mesh.material.uniforms.u_light_dir.value.toArray()).toEqual([-0.4531539381, 0.4226179123, 0.7848858833]);
    expect(other.uniforms.u_light_dir.value).toEqual(initial);
  });

  it("decodes signed packed normals without losing low bits or using W", () => {
    const geometry = new BufferGeometry();
    const words = new Uint32Array([0, 3 | (1020 << 10) | (3 << 30), 512 << 20, 0]);
    geometry.setAttribute("normal", new BufferAttribute(new Int8Array(words.buffer, 4), 4, true));
    const mesh = new Mesh(geometry, new FFLShaderMaterial({ modulateType: 4 }));
    prepareCreatorMesh(mesh, 33, true);
    const normal = geometry.getAttribute("normal");
    expect(normal.itemSize).toBe(3);
    expect(normal.normalized).toBe(false);
    expect(normal.array).toEqual(new Float32Array([0.6, -0.8, 0, 0, 0, -1, 0, 0, 0]));
  });

  it("packs interleaved positions and UVs without changing normals or hair highlights", () => {
    const geometry = new BufferGeometry();
    const positions = new InterleavedBuffer(new Float32Array([16.89688, 10.20677, -0.42495, 0]), 4);
    geometry.setAttribute("position", new InterleavedBufferAttribute(positions, 3, 0));
    geometry.setAttribute("uv", new Float32BufferAttribute([2, 0.73576], 2));
    const normal = new Float32BufferAttribute([0, 1, 0], 3);
    geometry.setAttribute("normal", normal);
    const material = new FFLShaderMaterial({ modulateType: 4 });
    const mesh = new Mesh(geometry, material);
    prepareCreatorMesh(mesh, 33);
    const position = geometry.getAttribute("position");
    expect(position).toBeInstanceOf(Float16BufferAttribute);
    expect(position.getX(0)).toBe(16.890625);
    expect(position.getZ(0)).toBe(-0.4248046875);
    expect(geometry.getAttribute("uv").getY(0)).toBe(0.7353515625);
    expect(geometry.getAttribute("normal")).toBe(normal);
    expect(material.uniforms.u_material_specular_power.value).toBe(10);
    prepareCreatorMesh(mesh, 33);
    expect(geometry.getAttribute("position")).toBe(position);
  });

  it.each([34, 57])("retains native geometry and cap shading for style %i", (hairType) => {
    const geometry = new BufferGeometry();
    const position = new Float32BufferAttribute([16.89688, 10.20677, -0.42495], 3);
    const uv = new Float32BufferAttribute([2, 0.73576], 2);
    geometry.setAttribute("position", position);
    geometry.setAttribute("uv", uv);
    const material = new FFLShaderMaterial({ modulateType: 4 });
    prepareCreatorMesh(new Mesh(geometry, material), hairType, true);
    expect(geometry.getAttribute("position")).toBe(position);
    expect(geometry.getAttribute("uv")).toBe(uv);
    expect(material.uniforms.u_material_specular_mode.value).toBe(0);
    expect(material.uniforms.u_material_specular_power.value).toBe(2);
  });

  it.each([33, 34, 57])("sets the Blinn exponent for style %i", (hairType) => {
    const material = new FFLShaderMaterial({ modulateType: 4, useSpecularModeBlinn: hairType === 33 });
    prepareCreatorMesh(new Mesh(new BufferGeometry(), material), hairType);
    expect(material.uniforms.u_material_specular_mode.value).toBe(0);
    expect(material.uniforms.u_material_specular_power.value).toBe(2);
  });

  it("keeps the lower corner fixed and skips unverified resolutions", () => {
    const transform = creatorMaskTransform(512)!;
    expect(new Vector3(-1, -1, 0).applyMatrix4(transform).toArray()).toEqual([-1, -1, 0]);
    expect(new Vector3(1, 1, 0).applyMatrix4(transform).x).toBeCloseTo(1.000128, 8);
    expect(creatorMaskTransform(256)).toBeNull();
    expect(creatorMaskTransform(1024)).toBeNull();
  });
});

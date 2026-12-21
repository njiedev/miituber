import { BufferAttribute, DataUtils, Float16BufferAttribute, Matrix4, Mesh, type Object3D, type ShaderMaterial } from "three";

// FFL.js rounds the default direction to five decimals. Keep the full
// OpenMii Wii U direction local to the opt-in native model's materials.
export function setNativeCreatorLight(node: Object3D) {
  if (node instanceof Mesh) {
    node.material.uniforms?.u_light_dir?.value.set(-0.4531539381, 0.4226179123, 0.7848858833);
  }
}

// OpenMii's compressed resource uses half floats. Its standard FFRA
// reader keeps the original positions and UVs, including the face mask.
function packCreatorGeometry(mesh: Mesh) {
  const { geometry } = mesh;
  for (const name of ["position", "uv"]) {
    const attr = geometry.getAttribute(name);
    if (!attr || attr instanceof Float16BufferAttribute) continue;
    const half = new Uint16Array(attr.count * attr.itemSize);
    for (let i = 0, n = 0; i < attr.count; i++) {
      for (let j = 0; j < attr.itemSize; j++) {
        half[n++] = DataUtils.toHalfFloat(attr.getComponent(i, j));
      }
    }
    geometry.setAttribute(name, new Float16BufferAttribute(half, attr.itemSize));
  }
}

// With byte conversion disabled, FFL.js exposes each signed 10:10:10:2
// word as four bytes. Normalize XYZ before interpolation and discard W.
function unpackCreatorNormals(mesh: Mesh) {
  const normal = mesh.geometry.getAttribute("normal");
  if (!(normal?.array instanceof Int8Array) || normal.itemSize !== 4) return;
  const bytes = normal.array;
  const words = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const xyz = new Float32Array(normal.count * 3);
  for (let i = 0; i < normal.count; i++) {
    const word = words.getUint32(i * 4, true);
    const x = ((word << 22) >> 22) / 511;
    const y = ((word << 12) >> 22) / 511;
    const z = ((word << 2) >> 22) / 511;
    const length = Math.hypot(x, y, z) || 1;
    xyz.set([x / length, y / length, z / length], i * 3);
  }
  mesh.geometry.setAttribute("normal", new BufferAttribute(xyz, 3));
}

export function prepareCreatorMesh(mesh: Mesh, hairType: number, nativeGeometry = false) {
  if (nativeGeometry) unpackCreatorNormals(mesh);
  else packCreatorGeometry(mesh);

  // FFL selects Blinn for missing tangents. OpenMii also selects it for
  // the two built-in knit caps and uses a common exponent for this mode.
  const material = mesh.material as ShaderMaterial & { useSpecularModeBlinn: boolean };
  if (hairType === 34 || hairType === 57) material.useSpecularModeBlinn = true;
  if (material.useSpecularModeBlinn) material.uniforms.u_material_specular_power.value = 2;
}

// Map the 512-pixel OpenMii grid to clip space from its (-1, -1) corner.
// This only applies to facial feature quads at the verified resolution.
export function creatorMaskTransform(resolution: number) {
  if (resolution !== 512) return null;
  const scale = resolution * 0.0039065 / 2;
  return new Matrix4().makeScale(scale, scale, 1).setPosition(scale - 1, scale - 1, 0);
}

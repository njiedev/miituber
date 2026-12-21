import type { BufferGeometry } from "three";

// The two triangles interpolate UVs independently. FFL splits the quad
// along 1 to 3, while the modern 512px mask uses 0 to 2. Even a one-byte
// sampling difference can cross the Miitomo shader's alpha threshold.
export function alignMaskQuad(geometry: BufferGeometry) {
  const index = geometry.index;
  if (geometry.getAttribute("position")?.count !== 4 || index?.count !== 6) return;
  if (![2, 1, 3, 1, 3, 0].every((vertex, i) => index.getX(i) === vertex)) return;
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
}

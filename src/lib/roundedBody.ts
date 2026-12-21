import * as THREE from "three";

type Ring = [distance: number, radius: number, depth: number, forward?: number];
const segments = 20;

// Author cross sections in the editor rig's bind space. Both GLBs use a
// horizontal arm bind pose, but their origins and joint positions differ.
class Surface {
  private positions: number[] = [];
  private joints: number[] = [];
  private weights: number[] = [];
  private indices: number[] = [];

  sweep(
    origin: THREE.Vector3, arm: -1 | 0 | 1, rings: Ring[],
    first: number, second = first, blend = (_distance: number) => 0,
  ) {
    for (const [row, [distance, radius, depth, forward = 0]] of rings.entries()) {
      const start = this.positions.length / 3;
      const weight = blend(distance);
      for (let j = 0; j < segments; j++) {
        const angle = j * 2 * Math.PI / segments;
        const radial = radius * Math.cos(angle);
        this.positions.push(
          origin.x + (arm ? arm * distance : radial),
          origin.y + (arm ? -arm * radial : distance),
          origin.z + forward + depth * Math.sin(angle),
        );
        this.joints.push(first, second, 0, 0);
        this.weights.push(1 - weight, weight, 0, 0);
        if (!row) continue;
        const i = start + j, next = start + (j + 1) % segments;
        this.indices.push(i - segments, i, next, i - segments, next, next - segments);
      }
    }
  }

  geometry() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(this.joints, 4));
    geometry.setAttribute("skinWeight", new THREE.Float32BufferAttribute(this.weights, 4));
    geometry.setIndex(this.indices);
    geometry.computeVertexNormals();
    return geometry;
  }
}

export function buildRoundedBody(model: THREE.Object3D, female: boolean) {
  const originals: THREE.SkinnedMesh[] = [];
  model.traverse(node => {
    if (node instanceof THREE.SkinnedMesh) originals.push(node);
  });
  const source = originals[0];
  const parent = source.parent!;
  const { bones, boneInverses } = source.skeleton;
  function joint(name: string) {
    const index = bones.findIndex(b => b.name === name);
    if (index < 0) throw new Error(`Missing editor joint ${name}`);
    return index;
  }
  const point = (index: number) =>
    new THREE.Vector3().setFromMatrixPosition(boneInverses[index].clone().invert());

  const shirt = new Surface(), skin = new Surface(), shoes = new Surface(), pants = new Surface();
  const chest = joint("chest"), hip = joint("hip");
  const hem = female ? -.22 : -.16;
  const width = female ? .292 : .265;
  shirt.sweep(point(chest), 0, [
    [hem, 0, 0], [hem, width, .194], [hem + .015, width, .194],
    [.045, .239, .181], [.28, .225, .163], [.406, .222, .153],
    [.485, .211, .126], [.553, .159, .1], [.584, .108, .09],
    [.61, .09, .09], [.61, 0, 0],
  ], hip, chest, y => THREE.MathUtils.smoothstep(y, -.05, .29));
  pants.sweep(point(hip), 0, [
    [-.218, 0, 0], [-.202, .166, .122], [-.156, .205, .155],
    [-.06, .209, .16], [.02, 0, 0],
  ], hip);

  for (const side of ["l", "r"]) {
    const sign = side === "l" ? 1 : -1;
    const upper = joint("arm_" + side + "1"), lower = joint("arm_" + side + "2");
    const wrist = joint("wrist_" + side);
    shirt.sweep(point(upper), sign, [
      [-.09, 0, 0], [-.07, .064, .073], [-.025, .094, .096],
      [.05, .1, .105], [.21, .09, .094], [.29, .088, .094],
      [.34, .089, .095], [.405, .092, .096], [.55, .102, .107],
      [.596, .107, .111], [.601, .113, .115], [.62, .113, .115], [.62, 0, 0],
    ], upper, lower, d => THREE.MathUtils.smoothstep(d, .23, .43));
    // Flatten the palm slightly and round off the knuckles.
    skin.sweep(point(wrist), sign, [
      [-.113, 0, 0], [-.105, .071, .07], [-.045, .084, .085],
      [.014, .103, .099, .006], [.055, .098, .095, .01],
      [.085, .072, .076, .014], [.102, .034, .042, .015], [.106, 0, 0, .015],
    ], lower, wrist, d => THREE.MathUtils.smoothstep(d, -.09, 0));

    const thigh = joint("foot_" + side + "1"), shin = joint("foot_" + side + "2");
    const ankle = joint("ankle_" + side);
    pants.sweep(point(shin), 0, [
      [-.25, 0, 0], [-.25, .087, .096], [-.23, .088, .096],
      [-.12, .097, .103], [-.05, .1, .106], [0, .101, .107],
      [.06, .102, .109], [.25, .106, .117], [.325, .106, .12], [.42, 0, 0],
    ], shin, thigh, y => THREE.MathUtils.smoothstep(y, -.085, .085));
    skin.sweep(point(ankle), 0, [
      [-.06, .074, .077], [0, .075, .078], [.045, .076, .08], [.09, .076, .08],
    ], ankle, shin, y => THREE.MathUtils.smoothstep(y, 0, .045));
    shoes.sweep(point(ankle), 0, [
      [-.139, 0, 0, .047], [-.139, .096, .152, .047],
      [-.13, .103, .159, .047], [-.113, .104, .16, .047],
      [-.106, .101, .156, .047], [-.08, .1, .151, .044],
      [-.053, .096, .125, .023], [-.015, .091, .098],
      [-.005, .091, .098], [-.005, 0, 0],
    ], ankle);
  }

  // Replace only the cloned meshes. All four surfaces share one skeleton.
  for (const mesh of originals) mesh.removeFromParent();
  function add(name: string, surface: Surface) {
    const mesh = new THREE.SkinnedMesh(surface.geometry(), new THREE.MeshBasicMaterial());
    mesh.name = name;
    mesh.bind(source.skeleton, source.bindMatrix);
    parent.add(mesh);
    return mesh;
  }
  return {
    shirt: add("shirt", shirt),
    skin: add("skin", skin),
    shoes: add("shoes", shoes),
    pants: add("pants", pants),
  };
}

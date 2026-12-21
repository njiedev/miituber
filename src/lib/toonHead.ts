import { buildWithPackedNormals } from "./packedNormals";
import FFLShaderMaterial from "ffl.js/materials/FFLShaderMaterial.js";
import { FFLModulateType as Part } from "ffl.js";

import { BufferAttribute, DataUtils, Vector3, type Mesh } from "three";
import type { FFL, CharModel } from "ffl.js";

// Reuse FFL.js pigment/alpha decoding. Only the lighting stage changes.
// Band locations are in the original head mesh coordinates.
export class ToonHead extends FFLShaderMaterial {
  constructor(options?: ConstructorParameters<typeof FFLShaderMaterial>[0]) {
    super(options);
    this.vertexShader = "varying vec3 localPoint;\n" + this.vertexShader.replace(
      /void main\(\)\s*\{/, "$&\n localPoint = position;",
    );
    const lighting = this.fragmentShader.indexOf("if(u_light_enable)");
    if (lighting < 0) throw new Error("Unknown FFL lighting stage");
    this.fragmentShader = `
      varying vec3 localPoint;
      uniform int part;
      const vec3 toonLuma = vec3(.2126, .7152, .0722);
      ${this.fragmentShader.slice(0, lighting)}
      vec3 n = normalize(v_normal);
      vec3 eye = normalize(-v_position.xyz);
      vec3 ink = color.rgb;
      bool dark = dot(n, normalize(vec3(-5., 6., 30.))) <= .5;
      float depth = .125;
      // Rim parameters: grazing angle cutoff, white and pigment contributions.
      vec3 rim = vec3(pow(.4, 1./3.), .27, .3);
      if (part == ${Part.SHAPE_HAIR}) {
        float occlusion = v_color.r;
        float y = dot(localPoint, normalize(vec3(0.,10.,-1.)));
        float stripe = smoothstep(46.,52.,y) * (1. - smoothstep(50.,56.,y));
        float slope = dot(n, normalize(vec3(0.,-2.,1.)));
        if (!dark) {
          vec3 sheen = .4 + .42 * (dot(ink,toonLuma) - ink);
          ink += sheen * stripe * v_color.g * .25 * (1. + slope);
        }
        ink *= 1. - .5 * occlusion;
        depth *= .5 - occlusion;
        rim = vec3(pow(.3,.2), vec2(.24 - .16 * occlusion));
      } else if (part == ${Part.SHAPE_FACELINE} || part == ${Part.SHAPE_FOREHEAD}) {
        rim = vec3(pow(.3,1./6.3), .108, .12);
      } else if (part == ${Part.SHAPE_NOSE}) {
        vec2 spot = localPoint.xy * vec2(2.,1.) + vec2(.2,.4);
        ink *= 1.2 - .2 * smoothstep(0.,1.,dot(spot,spot));
        rim = vec3(pow(.35,1./3.), .3, 0.);
      } else if (part == ${Part.SHAPE_CAP} || part == 9 || part == 10) {
        // FFL body materials reuse slots 9 and 10 for shirts and pants.
        rim = vec3(pow(.7,1./3.), .12, .6);
      }
      if (part != ${Part.SHAPE_GLASS}) {
        if (dark) ink = (ink + .115 * (ink - dot(ink,toonLuma))) * (1. - depth);
        if (part != ${Part.SHAPE_MASK} && 1. - dot(n,eye) >= rim.x)
          ink += rim.y + rim.z * ink;
      }
      gl_FragColor = vec4(ink, color.a);
    }`;
    this.uniforms.part = { value: this.modulateType };
  }
}

// Remap signed packed components across the full 10-bit and 8-bit ranges.
// FFL.js normally asks WASM to truncate these to signed normalized bytes.
export function toonNormal(component: number) {
  // Preserve single precision at the normalized midpoint between byte
  // values. In particular, -1/3 rounds slightly away from zero.
  const unit = Math.fround((2 * component + 1) / 1023);
  return Math.floor(unit * 127.5 - 0.5);
}

export function createToonHead(ffl: FFL, build: () => CharModel, nativeGeometry = false): CharModel {
  const model = buildWithPackedNormals(ffl, build);
  for (const mesh of model.meshes.children as Mesh[]) {
    // At grazing angles the mask can overlap itself. OpenMii writes
    // depth here so the nearer feature wins regardless of triangle order.
    if (nativeGeometry && mesh.material instanceof ToonHead && mesh.material.modulateType === Part.SHAPE_MASK) {
      mesh.material.depthWrite = true;
    }
    const { position, uv, normal } = mesh.geometry.attributes;
    // Match the half-precision resource layout before interpolation.
    for (const attr of [position, uv]) {
      if (nativeGeometry || !attr) continue;
      const a = attr.array;
      for (let i = 0; i < a.length; i++) a[i] = DataUtils.fromHalfFloat(DataUtils.toHalfFloat(a[i]));
    }
    const bytes = normal.array;
    // Quantizing a normal can move a fragment across a hard Toon band.
    // In native mode retain the direction of each packed FFRA vector.
    const directions = nativeGeometry ? new Float32Array(normal.count * 3) : null;
    const direction = new Vector3();
    for (let i = 0; i < bytes.length; i += 4) {
      const word = (bytes[i] & 255) | ((bytes[i + 1] & 255) << 8)
        | ((bytes[i + 2] & 255) << 16) | (bytes[i + 3] << 24);
      if (directions) {
        direction.set((word << 22) >> 22, (word << 12) >> 22, (word << 2) >> 22)
          .normalize().toArray(directions, i / 4 * 3);
        continue;
      }
      bytes[i] = toonNormal((word << 22) >> 22);
      bytes[i + 1] = toonNormal((word << 12) >> 22);
      bytes[i + 2] = toonNormal((word << 2) >> 22);
      bytes[i + 3] = 127;
    }
    if (directions) mesh.geometry.setAttribute("normal", new BufferAttribute(directions, 3));
  }
  return model;
}

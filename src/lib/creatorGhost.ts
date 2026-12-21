import { Color, Float32BufferAttribute, Mesh, ShaderMaterial, Vector3, type Object3D } from "three";
import type { CharModel, FFL } from "ffl.js";
import type { MiiAccessories } from "./miiData";
import { readBooleanPreference } from "./preferences";

export function ghostPreviewEnabled() {
  return readBooleanPreference("miituber.creatorGhost.v1", false);
}

export function useCreatorGhost(record: MiiAccessories | null) {
  return !!(record?.modernCreator && record.ghost && ghostPreviewEnabled());
}

// The preview uses byte RGB. Favorite blue differs from the FFRA shade.
export function ghostFavorite(index: number, color: Color) {
  if (index === 5) return new Color(10 / 255, 72 / 255, 188 / 255);
  const byte = (c: number) => Math.round(c * 255) / 255;
  return new Color(byte(color.r), byte(color.g), byte(color.b));
}

// The glow responds to small changes in the normal. Keep all ten bits
// from FFRA instead of letting FFL truncate each component to a byte.
export function createGhostHead(ffl: FFL, build: () => CharModel) {
  let model: CharModel;
  ffl.module._FFLSetNormalIsSnorm8_8_8_8(false);
  try {
    model = build();
  } finally {
    ffl.module._FFLSetNormalIsSnorm8_8_8_8(true);
  }
  const normal = new Vector3();
  for (const mesh of model.meshes.children) {
    if (!(mesh instanceof Mesh)) continue;
    const attr = mesh.geometry.getAttribute("normal");
    if (!attr || attr.itemSize !== 4 || !(attr.array instanceof Int8Array)) continue;
    const data = new DataView(attr.array.buffer, attr.array.byteOffset, attr.array.byteLength);
    const xyz = new Float32Array(attr.count * 3);
    for (let i = 0; i < attr.count; i++) {
      const bits = data.getInt32(i * 4, true);
      normal.set(bits << 22 >> 22, bits << 12 >> 22, bits << 2 >> 22).normalize().toArray(xyz, i * 3);
    }
    mesh.geometry.setAttribute("normal", new Float32BufferAttribute(xyz, 3));
  }
  return model;
}

// Adjust the final Miitomo lighting pass on this instance only. Leave the
// expression texture, accessory materials and fabric overlays intact.
export function shadeGhost(root: Object3D, tint: Color, head: boolean, painted: boolean, skin: ShaderMaterial) {
  const seen = new Set<ShaderMaterial>();
  root.traverse(node => {
    if (!(node instanceof Mesh)) return;
    const mat = node.material;
    if (!(mat instanceof ShaderMaterial) || seen.has(mat) || !mat.uniforms.uLUTSpecTexture) return;
    const part = node.geometry.userData.modulateType;
    seen.add(mat);
    // Facial overlays share the skin tables but retain their texture alpha.
    for (const name of ["uLUTSpecTexture", "uLUTFresTexture"]) {
      mat.uniforms[name].value = skin.uniforms[name].value;
    }
    if (head && (part === 6 || part === 7)) mat.depthWrite = true;
    if (head && ![0, 1, 2, 3, 4].includes(part)) return;
    const hair = head && part === 4;
    if (hair) mat.uniforms.uColor0Multiply.value = 230 / 255;
    const face = head && (part === 0 || part === 3);
    const before = mat.onBeforeCompile;
    const key = mat.customProgramCacheKey();
    mat.customProgramCacheKey = () => key + "/ghost/" + [head, part, painted].join("/");
    mat.onBeforeCompile = (shader, renderer) => {
      // Preserve both LUT terms before the ordinary fabric pass attenuates them.
      shader.fragmentShader = shader.fragmentShader.replace("specular += fresnel;",
        "vec3 highlights = specular + fresnel; specular += fresnel;");
      before.call(mat, shader, renderer);
      const garment = !!shader.uniforms.garmentDyes;
      if (!head && !garment && part !== 3) return;
      shader.uniforms.spiritTint = { value: tint };
      const pigment = hair ? painted ? "albedoColor.rgb" : "(spiritTint - 0.25)" : "spiritTint";
      // The head adds the grazing term twice. The garment mask separates
      // exposed skin from opaque fabric, which keeps its diffuse dyes.
      const strength = face || garment ? "6.25" : "2.5";
      shader.fragmentShader = "uniform vec3 spiritTint;\n" + shader.fragmentShader.replace(
        "gl_FragColor = colorOut;",
        `
        vec3 hue = ${hair && painted ? "albedoColor.rgb" : "spiritTint"};
        if (length(hue) < 0.001) hue = vec3(1.0);
        vec3 shine = ${garment ? "highlights" : "(highlights + fresnel)"} * hue * ${strength};
        vec3 light = vDiffuseColor.rgb * ${pigment} + shine;
        gl_FragColor = vec4(light, clamp(shine.r, 0.65, 1.0));
        ${garment ? `
        if (garmentMask.a > 0.5) {
          gl_FragColor = vec4(vDiffuseColor.rgb * albedoColor.rgb + highlights * spiritTint, colorOut.a);
        }` : ""}
        `,
      );
    };
    mat.needsUpdate = true;
  });
}

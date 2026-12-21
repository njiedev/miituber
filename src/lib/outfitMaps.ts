import * as THREE from "three";
import { readMasks } from "./bodyPack";
import { garments } from "./wardrobe";
import type { MiiAccessories } from "./miiData";

type Dyes = Record<"shirt" | "pants" | "shoes" | "skin", THREE.Color>;
type Fabric = { weights: THREE.Matrix3; skin: THREE.Color; overlay?: THREE.Texture; layered: boolean };
const fabrics = new WeakMap<THREE.Texture, Fabric>();

// These common colors are reserved for skin in the wardrobe. Shoes still
// accept them. Keep fallback dyes in display RGB regardless of Three defaults.
const reserved = new Set([7, 22, 78, 79, 84, 91, 92, 93, 94]);
const trousers = { normal: 0x40464e, favorite: 0x702010, transferred: 0x284078, special: 0xc0a030 };

export function wardrobeColors(colors: Dyes, favorite: THREE.Color, items?: MiiAccessories | null) {
  const { shirt, pants, outfit, pantsStatus } = items ?? {};
  const fallback = outfit === 53 ? 0xffffff : trousers[pantsStatus ?? "normal"];
  return {
    ...colors,
    shirt: shirt === undefined || reserved.has(shirt) ? favorite : colors.shirt,
    pants: pants === undefined || reserved.has(pants)
      ? new THREE.Color().setHex(fallback, THREE.LinearSRGBColorSpace) : colors.pants,
  };
}

// The three mask channels select the columns. Artwork uses its own RGB.
export function dyeMatrix({ shirt, shoes, pants }: Dyes, untinted = false) {
  if (untinted) return new THREE.Matrix3();
  return new THREE.Matrix3().set(
    shirt.r, shoes.r, pants.r,
    shirt.g, shoes.g, pants.g,
    shirt.b, shoes.b, pants.b,
  );
}

async function decode(bytes: Uint8Array, overlay = false, composite = false) {
  // Match the GLB UV origin and sample premultiplied weights without sRGB conversion.
  const image = await createImageBitmap(new Blob([Uint8Array.from(bytes)]), {
    colorSpaceConversion: "none", premultiplyAlpha: "premultiply",
    // The opaque referee detail passes through a square 512px texture before dyeing.
    ...(composite ? { resizeWidth: 512, resizeHeight: 512, resizeQuality: "low" as const } : {}),
  });
  const map = new THREE.CanvasTexture(image);
  map.flipY = false;
  map.wrapS = map.wrapT = THREE.MirroredRepeatWrapping;
  map.generateMipmaps = overlay;
  map.minFilter = overlay ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  map.addEventListener("dispose", () => image.close());
  return map;
}

export async function outfitMaps(female: boolean, outfit: number | undefined, colors: Dyes,
  variant?: number, layered = false) {
  const parts = garments(female, outfit, variant);
  const files = await readMasks(parts.flatMap(p => p.overlay ? [p.mask, p.overlay] : [p.mask]));
  const maps = new Map<string, THREE.Texture>();
  await Promise.all(parts.map(async ({ name, mask, overlay, untinted }) => {
    if (!files[mask]) return;
    const map = await decode(files[mask], false, layered && untinted);
    const layer = overlay ? await decode(files[overlay], true) : undefined;
    if (layer) map.addEventListener("dispose", () => layer.dispose());
    fabrics.set(map, { weights: dyeMatrix(colors, untinted && !layered), skin: colors.skin, overlay: layer, layered });
    maps.set("clothes_" + (female ? "f_" : "m_") + name, map);
  }));
  return maps;
}

// Interpolate the mask before dyeing. Baking to 8 bits first clips bright
// combinations and filters the independently mipmapped artwork incorrectly.
export function applyOutfitDyes(model: THREE.Object3D, skin?: THREE.ShaderMaterial["uniforms"]) {
  model.traverse(node => {
    if (!(node instanceof THREE.Mesh)) return;
    const material = node.material as THREE.MeshBasicMaterial;
    const fabric = material.map && fabrics.get(material.map);
    if (!fabric) return;
    material.onBeforeCompile = shader => {
      shader.uniforms.garmentDyes = { value: fabric.weights };
      shader.uniforms.layeredGarment = { value: fabric.layered };
      shader.uniforms.garmentSkin = { value: fabric.skin };
      shader.uniforms.garmentOverlay = { value: fabric.overlay ?? null };
      shader.uniforms.hasGarmentOverlay = { value: !!fabric.overlay };
      // FFL.js uses a different albedo sampler for each lighting style.
      // Keep lighting, alpha tests and all other texture reads intact.
      const source = shader.fragmentShader.replace("#include <map_fragment>", THREE.ShaderChunk.map_fragment);
      let albedo = source.replace(/texture(?:2D)?\(\s*(map|uAlbedoTexture|s_texture|s_Tex)\s*,\s*(\w+)\s*\)/g,
        "dyeGarment($&, $2)");
      // Miitomo suppresses the directional highlight on opaque fabric.
      if (shader.uniforms.uLUTSpecTexture) {
        albedo = albedo.replace("specular += fresnel;", "specular = fresnel + specular * (1.0 - garmentMask.a);");
      }
      if (skin) {
        shader.uniforms.favoriteShirt = { value: node.geometry.userData.modulateType === 9 };
        albedo = switchLighting(albedo, shader.uniforms, skin);
      }
      shader.fragmentShader = `
        uniform mat3 garmentDyes;
        uniform vec3 garmentSkin;
        uniform sampler2D garmentOverlay;
        uniform bool hasGarmentOverlay;
        uniform bool layeredGarment;
        vec4 garmentMask;
        vec4 dyeGarment(vec4 mask, vec2 uv) {
          garmentMask = mask;
          vec3 rgb = garmentDyes * mask.rgb;
          rgb = layeredGarment ? mix(garmentSkin, rgb, mask.a) : rgb + garmentSkin * (1.0 - mask.a);
          if (hasGarmentOverlay) {
            vec4 art = texture2D(garmentOverlay, uv);
            rgb = mix(rgb, art.rgb, art.a);
          }
          return vec4(rgb, 1.0);
        }
      ` + albedo;
    };
  });
}

// Select lighting parameters per pixel, retaining FFL's lighting equation.
// Type 9 carries favorite-shirt highlights. Custom dyes use matte fabric.
function switchLighting(source: string, uniforms: THREE.ShaderMaterial["uniforms"],
  skin: THREE.ShaderMaterial["uniforms"]) {
  const fabric: Record<string, string> = {
    HalfLambertFactor: "0.5", SpecularFactorA: "1.0", SpecularShinness: "0.8",
    RimPower: "1.0", RimWidth: "0.3", RimColor: "vec3(-0.02, -0.02, -0.05)",
    SssColor: "vec3(0.0)", SpecularColor: "vec3(0.0)",
  };
  const start = source.indexOf("vec3 preNormal");
  if (start < 0) return source;
  let declarations = "uniform bool favoriteShirt;\n";
  for (const key of Object.keys(fabric)) {
    uniforms["skin" + key] = skin["u_" + key];
    declarations += `uniform ${key.endsWith("Color") ? "vec3" : "float"} skin${key};\n`;
  }
  const lighting = source.slice(start).replace(/\bu_(\w+)\b/g, (name, key) => {
    if (!(key in fabric)) return name;
    return `(garmentMask.a <= 0.5 ? skin${key} :
      (favoriteShirt && garmentMask.r > 0.5 ? ${name} : ${fabric[key]}))`;
  });
  return declarations + source.slice(0, start) + lighting;
}

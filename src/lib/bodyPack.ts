import { preparePackMotion } from "./packMotion";
import type { GLTF, GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

export const packStyles = {
  miitomo: "Miitomo", wii: "Wii", wiiu: "Wii U", switch: "Switch", streetpass: "StreetPass",
};
export type PackStyle = keyof typeof packStyles;

// Only the tested, self-contained bundle is supported. Check before inflating
// or invoking GLTFLoader (which can otherwise fetch external resources).
const digest = "c53e14ae10d269cf4857c8f09e2543dd986c5784d45c57d3bc6dfff1e1caec05";
const clothesDigest = "2de1bef2a915d64f84b0d3bba460ff6bd59e992f72015e10818eed90c451a444";
let clothes: Uint8Array | undefined;
export function hasClothes() { return !!clothes; }
let pack: Uint8Array | undefined;
const templates = new Map<string, Promise<GLTF>>();

async function verify(data: ArrayBuffer, expected: string) {
  const hash = await crypto.subtle.digest("SHA-256", data);
  if (Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, "0")).join("") !== expected) {
    throw new Error("Unsupported body pack");
  }
  return new Uint8Array(data);
}

export async function importBodyPack(files: File[]) {
  const body = files.find(file => file.name === "body.zip");
  const masks = files.find(file => file.name === "clothes.zip");
  if (!body || !masks || files.length !== 2) throw new Error("Unsupported body pack");
  [pack, clothes] = await Promise.all([
    body.arrayBuffer().then(bytes => verify(bytes, digest)),
    masks.arrayBuffer().then(bytes => verify(bytes, clothesDigest)),
  ]);
}

export async function readMasks(names: string[]) {
  if (!clothes || !names.length) return {};
  const { unzipSync } = await import("three/examples/jsm/libs/fflate.module.js");
  return unzipSync(clothes, { filter: entry => names.includes(entry.name) });
}

export async function loadPackBody(loader: GLTFLoader, style: PackStyle, female: boolean) {
  const bytes = pack;
  if (!bytes) throw new Error("Missing bundled body models");
  const { unzipSync } = await import("three/examples/jsm/libs/fflate.module.js");
  function load(name: string) {
    let result = templates.get(name);
    if (!result) {
      const files = unzipSync(bytes!, { filter: entry => entry.name === name });
      result = loader.parseAsync(Uint8Array.from(files[name]).buffer, "").then(gltf => {
        gltf.animations.forEach(preparePackMotion);
        return gltf;
      });
      templates.set(name, result);
      result.catch(() => templates.delete(name));
    }
    return result;
  }
  const [body, motion] = await Promise.all([
    load("miiBody" + (female ? "F_" : "M_") + style + ".glb"),
    style === "miitomo" ? load("miiBodyAnim_miitomo.glb") : undefined,
  ]);
  return { scene: body.scene, animations: motion?.animations ?? body.animations };
}

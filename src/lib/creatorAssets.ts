import { importBodyPack } from "./bodyPack";
import { MODERN_HAT_COUNT, updateHatPack } from "./hatPack";
import { decodeMasks, setBundledMasks } from "./shineMasks";
import { creatorArchiveSha256 } from "./creatorArchive";

// Normal builds use MiiTuber's own models. A private build can supply the
// verified comparison archive without placing it in the public source tree.
declare const __CREATOR_ARCHIVE_URL__: string | null;

export async function loadCreatorAssets(assetUrl = __CREATOR_ARCHIVE_URL__) {
  if (!assetUrl) return false;
  const response = await fetch(assetUrl);
  if (!response.ok) throw new Error("Cannot read bundled Creator assets");
  const data = await response.arrayBuffer();
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  if (Array.from(digest, byte => byte.toString(16).padStart(2, "0")).join("") !== creatorArchiveSha256) {
    throw new Error("Unexpected bundled Creator assets");
  }

  const { unzipSync } = await import("three/examples/jsm/libs/fflate.module.js");
  const entries = Object.entries(unzipSync(new Uint8Array(data))).map(([name, bytes]) =>
    new File([Uint8Array.from(bytes)], name, { type: name.endsWith(".png") ? "image/png" : "application/octet-stream" }));
  const [hats, masks] = await Promise.all([
    updateHatPack(entries.filter(file => /\.(glb|json)$/.test(file.name)), async () => {}),
    decodeMasks(entries.filter(file => file.name.endsWith(".png"))),
    importBodyPack(entries.filter(file => file.name.endsWith(".zip"))),
  ]);
  if (hats.count !== MODERN_HAT_COUNT || Object.keys(masks).length !== 14) {
    throw new Error("Incomplete bundled Creator assets");
  }
  setBundledMasks(masks);
  return true;
}

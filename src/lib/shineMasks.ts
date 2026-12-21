import { CanvasTexture } from "three";

const key = "miituber.eyeShineMasks.v1";
const size = 64;
const encodedLength = 4 * Math.ceil(size ** 2 / 3);
type Masks = Record<number, string>;
let includedMasks: Masks = {};

export function setBundledMasks(masks: Masks) {
  includedMasks = masks;
}

export function bundledMaskCount() {
  return Object.keys(includedMasks).length;
}

export function maskStyle(name: string) {
  const match = /^eyeShine_([1-9]|1[0-4])\.png$/i.exec(name);
  return match ? Number(match[1]) : null;
}

export function readMasks(): Masks {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "{}");
    const masks: Masks = {};
    for (let i = 1; i <= 14; i++) {
      const value = saved[i];
      if (typeof value === "string" && value.length === encodedLength && atob(value).length === size ** 2) {
        masks[i] = value;
      }
    }
    return masks;
  } catch {
    return {};
  }
}

export function saveMasks(masks: Masks) {
  if (Object.keys(masks).length) localStorage.setItem(key, JSON.stringify(masks));
  else localStorage.removeItem(key);
}

// Store only 8-bit coverage. Discard filenames, metadata and unused channels.
export async function decodeMasks(files: File[]): Promise<Masks> {
  const masks: Masks = {};
  for (const file of files) {
    if (/^eyeShine_0\.png$/i.test(file.name)) continue;
    const style = maskStyle(file.name);
    if (!style || masks[style] || file.size > 65536) throw new Error("Invalid mask selection");
    if (file.size < 24) throw new Error("Incomplete PNG header");
    const header = new DataView(await file.slice(0, 24).arrayBuffer());
    if (header.getUint32(0) !== 0x89504e47 || header.getUint32(4) !== 0x0d0a1a0a ||
        header.getUint32(16) !== size || header.getUint32(20) !== size) {
      throw new Error("Expected a 64 by 64 PNG");
    }
    const bitmap = await createImageBitmap(file);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(bitmap, 0, 0);
      const rgba = ctx.getImageData(0, 0, size, size).data;
      masks[style] = btoa(String.fromCharCode(...rgba.filter((_, i) => i % 4 === 0)));
    } finally {
      bitmap.close();
    }
  }
  if (!Object.keys(masks).length) throw new Error("No masks selected");
  return masks;
}

export function localShine(style: number) {
  const encoded = readMasks()[style] ?? includedMasks[style];
  if (!encoded) return null;
  const coverage = atob(encoded);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const pixels = ctx.createImageData(size, size);
  for (let i = 0; i < coverage.length; i++) pixels.data[i * 4 + 3] = coverage.charCodeAt(i);
  ctx.putImageData(pixels, 0, 0);
  // Match procedural stamps: the shader flips V and samples alpha with mipmaps.
  return new CanvasTexture(canvas);
}

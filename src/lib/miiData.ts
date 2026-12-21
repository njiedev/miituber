import { ACCE_CATALOG } from "./miicCatalog";
import { MODERN_HAT_COUNT } from "./hatPack";

/** Old OSS Mii Creator exports: Ver3StoreData + NfpStoreDataExtention. */
const MIIC_LEGACY_SIZES = new Set([104, 106, 108]);

/** Offsets of the Mii Creator custom-data bytes in a legacy .miic. */
const MIIC_HAT_TYPE_OFFSET = 0x68;
const MIIC_HAT_COLOR_OFFSET = 0x69;
const MIIC_HAT_COUNT = 9;
const FAVORITE_COLOR_COUNT = 12;

export type ItemColor = { kind: "favorite" | "common"; index: number } | null;
export type AcceChoice = {
  id: number;
  primary: ItemColor;
  secondary: number | null;
  tertiary: number | null;
  variant: number;
};

/** Custom items a Mii Creator file selects on top of the base Mii. */
export type MiiAccessories = {
  acce?: AcceChoice;
  modernCreator?: true;
  ghost?: true;
  /** Mii Creator hat ID, 1-9 legacy or 1-53 modern, or 0 for other cosmetics. */
  hatType: number;
  /** Favorite-color index (0-11) for the hat, or null to use the Mii's own. */
  hatColor: number | null;
  hatCommonColor?: number;
  eyeShine?: number;
  mouthAngle?: number;
  /** Only modern hats follow hair flip. Undefined keeps the legacy fit. */
  mirrorHat?: boolean;
  hatBand?: number;
  hatTrim?: number;
  hatHairColor?: number;
  hairTip?: { color: number; x: number; y: number };
  leftSclera?: number;
  rightSclera?: number;
  facePaint?: number;
  shirt?: number;
  rightEye?: number;
  pants?: number;
  pantsStatus?: "special" | "transferred" | "favorite";
  shoes?: number;
  outfit?: number;
  outfitVariant?: number;
};

/** Thrown for recognized-but-unsupported formats; message is user-facing. */
export class UnsupportedMiiFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnsupportedMiiFormatError";
  }
}

// OpenMii MIIC_STRUCT offsets in FFL.js CharInfoConverter.fromStudio order.
// Use Studio rather than FFSD so all 100 common colors and 20 glasses survive.
// Each row is [offset, maximum, minimum = 0]. See MIIC.md for the field names.
const studioFields: [number, number, number?][] = [
  [60, 99], [61, 5], [66, 127],
  [67, 6], [75, 99], [76, 7], [77, 7], [78, 59], [79, 12], [80, 18],
  [68, 6], [69, 99], [70, 11], [71, 8], [72, 23], [73, 12], [74, 18, 3],
  [81, 109], [82, 11], [83, 11], [84, 11], [87, 11], [89, 1],
  [90, 99], [91, 7], [92, 19], [93, 20],
  [94, 99], [95, 1], [96, 131], [100, 127],
  [102, 8], [103, 1], [104, 16], [105, 30],
  [106, 6], [107, 99], [108, 8], [109, 35], [110, 18],
  [111, 8], [112, 5], [113, 16], [114, 8], [115, 17], [116, 18],
];

const modernSizes = new Set([128, 132, 134, 135, 138, 140]);

function unsupported(detail: string): never {
  throw new UnsupportedMiiFormatError(
    `${detail} Try exporting the Mii as an FFSD (.ffsd) file instead.`,
  );
}

function creatorStudio(bytes: Uint8Array): Uint8Array {
  const [version, platform] = bytes;
  const validVersion = bytes.length === 128 ? version === 4 : version >= 5 && version <= 7;
  if (!validVersion || platform > 6) {
    unsupported("Unsupported Mii Creator version or platform.");
  }
  return Uint8Array.from(studioFields, ([offset, max, min = 0]) => {
    const value = bytes[offset];
    if (value < min || value > max) unsupported(`Invalid Creator field at byte ${offset}.`);
    // Some exports pack paint as skin index + 10. FFL needs a valid skin underneath.
    return offset === 81 && value > 9 ? 0 : value;
  });
}

export function normalizeMiiBytes(bytes: Uint8Array): Uint8Array {
  if (modernSizes.has(bytes.length)) return creatorStudio(bytes);
  if (MIIC_LEGACY_SIZES.has(bytes.length)) return bytes.slice(0, 96);
  return bytes;
}

// Single-channel swatches use cap modulation. Layered masks can have
// empty channels, so only report dyes where the verified mask has coverage.
export function layeredHat(slot: number) {
  return slot > 0 && ![1, 2, 4, 5, 6, 8, 9, 15, 19, 20, 27, 33, 40, 42, 44, 48].includes(slot);
}

function creatorCosmetics(bytes: Uint8Array, omitted: string[]): MiiAccessories {
  const selected = (offset: number) => offset < bytes.length && bytes[offset] !== 255;
  function color(offset: number, label: string, count = 100) {
    if (!selected(offset)) return undefined;
    if (bytes[offset] < count) return bytes[offset];
    omitted.push(label);
    return undefined;
  }
  // Modern hats are zero-based. The existing GLBs and legacy IDs start at 1.
  const hatType = bytes[99] < MODERN_HAT_COUNT ? bytes[99] + 1 : 0;
  if (selected(99) && !hatType) omitted.push("hat");
  const hasBand = layeredHat(hatType) && ![38, 39].includes(hatType);
  const hasTrim = hasBand && ![3, 7, 13, 23, 30, 34, 36, 43, 51].includes(hatType);
  if (hatType && ((!hasBand && selected(126)) || (!hasTrim && selected(127)))) omitted.push("extra hat colors");
  let acce: AcceChoice | undefined;
  if (selected(101)) {
    if (bytes.length >= 138 && ACCE_CATALOG[bytes[101]]) {
      const dye = bytes[135];
      acce = {
        id: bytes[101],
        primary: dye < 12 ? { kind: "favorite", index: dye }
          : dye < 111 ? { kind: "common", index: dye - 11 } : null,
        secondary: bytes[136] < 100 ? bytes[136] : null,
        tertiary: bytes[137] < 100 ? bytes[137] : null,
        variant: selected(138) ? bytes[138] : -1,
      };
    } else omitted.push("accessory");
  }
  if (selected(124)) omitted.push("outfit");
  // OpenMii char-model.js, mask slots 0 and 1 in viewer order. Black
  // primary eyes suppress both sclera tints except for personality 24.
  const mode = color(123, "eye whites", 4);
  const tint = bytes[75] !== 8 || bytes[118] === 24;
  const rightEye = color(130, "alternate eye color");
  const eyeShine = color(131, "eye shine", 15);
  const rotation = color(128, "mouth rotation", 8) || 4;
  const tip = color(129, "hair tips");
  const positioned = bytes.length >= 135 && bytes[133] !== 0 && bytes[134] !== 0;
  const x = positioned ? bytes[133] : 4;
  const y = positioned ? bytes[134] : 4;
  if (tip !== undefined && (x > 7 || y > 7)) omitted.push("hair tip position");
  return {
    modernCreator: true,
    acce,
    ghost: bytes[118] === 24 ? true : undefined,
    hatType,
    hatColor: hatType ? color(97, "hat color", FAVORITE_COLOR_COUNT) ?? null : null,
    hatCommonColor: hatType ? color(98, "hat tint") : undefined,
    facePaint: bytes[81] > 9 ? bytes[81] - 10 : color(85, "face paint"),
    rightEye,
    eyeShine: eyeShine || undefined,
    mouthAngle: rotation === 4 ? undefined : (rotation - 4) * 8,
    mirrorHat: hatType ? Boolean(bytes[95]) : undefined,
    leftSclera: tint && (mode === 1 || mode === 2) ? bytes[75] : undefined,
    rightSclera: tint && (mode === 1 || mode === 3) ? rightEye ?? bytes[75] : undefined,
    hairTip: tip === undefined ? undefined : { color: tip, x: x > 7 ? 4 : x, y: y > 7 ? 4 : y },
    hatHairColor: hatType === 50 || hatType === 52 ? bytes[94] : undefined,
    hatTrim: hasTrim ? color(127, "hat trim") : undefined,
    hatBand: hasBand ? color(126, "hat band") : undefined,
    pants: color(117, "pants color"),
    pantsStatus: bytes[121] === 1 ? "special" : bytes[122] === 1 ? "transferred"
      : bytes[86] === 1 ? "favorite" : undefined,
    outfit: selected(124) ? bytes[124] : undefined,
    outfitVariant: selected(132) ? bytes[132] : undefined,
    shoes: color(125, "shoe color"),
    shirt: color(120, "shirt color"),
  };
}

export function parseMiiImport(originalBytes: Uint8Array, filename = "") {
  if (/\.miic$/i.test(filename) && !modernSizes.has(originalBytes.length) &&
      !MIIC_LEGACY_SIZES.has(originalBytes.length)) {
    unsupported("Unsupported Mii Creator file size.");
  }
  const renderBytes = normalizeMiiBytes(originalBytes);
  const omitted: string[] = [];
  const accessories = modernSizes.has(originalBytes.length)
    ? creatorCosmetics(originalBytes, omitted)
    : readMiiAccessories(originalBytes);
  return { originalBytes, renderBytes, accessories, omitted };
}

/**
 * Read Mii Creator custom items from an imported file. Only legacy .miic
 * files (106/108 bytes) carry them in a known layout; anything else, and hat
 * IDs outside the known catalog, yield null so the base Mii still renders.
 */
export function readMiiAccessories(bytes: Uint8Array): MiiAccessories | null {
  if (bytes.length <= MIIC_HAT_COLOR_OFFSET || !MIIC_LEGACY_SIZES.has(bytes.length)) {
    return null;
  }
  const hatType = bytes[MIIC_HAT_TYPE_OFFSET];
  if (hatType < 1 || hatType > MIIC_HAT_COUNT) return null;
  const rawColor = bytes[MIIC_HAT_COLOR_OFFSET];
  const hatColor =
    rawColor >= 1 && rawColor <= FAVORITE_COLOR_COUNT ? rawColor - 1 : null;
  return { hatType, hatColor };
}

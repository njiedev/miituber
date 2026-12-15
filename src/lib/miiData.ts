/** Old OSS Mii Creator exports: Ver3StoreData + NfpStoreDataExtention. */
const MIIC_LEGACY_SIZES = new Set([104, 106, 108]);

/** Offsets of the Mii Creator custom-data bytes in a legacy .miic. */
const MIIC_HAT_TYPE_OFFSET = 0x68;
const MIIC_HAT_COLOR_OFFSET = 0x69;
const MIIC_HAT_COUNT = 9;
const FAVORITE_COLOR_COUNT = 12;

/** Custom items a Mii Creator file selects on top of the base Mii. */
export type MiiAccessories = {
  /** Mii Creator hat ID, 1-9, or 0 for other cosmetics. */
  hatType: number;
  /** Favorite-color index (0-11) for the hat, or null to use the Mii's own. */
  hatColor: number | null;
  hatCommonColor?: number;
  facePaint?: number;
  shirt?: number;
  rightEye?: number;
  pants?: number;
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

function creatorCosmetics(bytes: Uint8Array, omitted: string[]): MiiAccessories {
  const selected = (offset: number) => offset < bytes.length && bytes[offset] !== 255;
  function color(offset: number, label: string, count = 100) {
    if (!selected(offset)) return undefined;
    if (bytes[offset] < count) return bytes[offset];
    omitted.push(label);
    return undefined;
  }
  // Modern hats are zero-based. The existing GLBs and legacy IDs start at 1.
  const hatType = bytes[99] < MIIC_HAT_COUNT ? bytes[99] + 1 : 0;
  if (selected(99) && !hatType) omitted.push("hat");
  if (hatType && (selected(126) || selected(127))) omitted.push("extra hat colors");
  if (selected(101)) omitted.push("accessory");
  if (selected(124)) omitted.push("outfit");
  if (selected(125)) omitted.push("shoes");
  if (selected(123) && bytes[123]) omitted.push("eye whites");
  if (selected(131)) omitted.push("eye shine");
  if (selected(128) && bytes[128] !== 4) omitted.push("mouth rotation");
  if (selected(129)) omitted.push("hair tips");
  return {
    hatType,
    hatColor: hatType ? color(97, "hat color", FAVORITE_COLOR_COUNT) ?? null : null,
    hatCommonColor: hatType ? color(98, "hat tint") : undefined,
    facePaint: bytes[81] > 9 ? bytes[81] - 10 : color(85, "face paint"),
    rightEye: color(130, "alternate eye color"),
    pants: color(117, "pants color"),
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

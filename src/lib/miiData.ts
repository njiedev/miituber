/**
 * Mii data format normalization.
 *
 * FFL.js accepts these byte lengths natively:
 *   96      FFLStoreData (.ffsd/.cfsd — 3DS/Wii U)
 *   74/76   RFLCharData/RFLStoreData (Wii)
 *   46/47   Mii Studio data (raw / URL-obfuscated)
 *
 * .miic (Mii Creator, mii.nxw.pw) comes in two generations:
 *   104/106/108  old OSS builds — Ver3StoreData + NfpStoreDataExtention.
 *                The first 96 bytes are a valid FFLStoreData (extended colors
 *                are down-mapped into the base struct), so truncation works.
 *                Byte 0x68 picks a custom hat (1-9, 0 = none) and 0x69 its
 *                color (favorite-color index + 1, 0 = the Mii's favorite).
 *   128          current exports — a different, undocumented layout (name at
 *                0x28, unpacked one-byte fields; NOT FFLStoreData-prefixed).
 *                No public spec or encoder exists, so these are rejected with
 *                a friendly error instead of FFL's CRC failure.
 */

/** Sizes FFL.js parses without help. */
const FFL_NATIVE_SIZES = new Set([46, 47, 74, 76, 96]);

const FFL_STORE_DATA_SIZE = 96;

/** Old OSS Mii Creator exports: Ver3StoreData + NfpStoreDataExtention. */
const MIIC_LEGACY_SIZES = new Set([104, 106, 108]);

/** Current (closed-source) Mii Creator export size. */
const MIIC_MODERN_SIZE = 128;

/** Offsets of the Mii Creator custom-data bytes in a legacy .miic. */
const MIIC_HAT_TYPE_OFFSET = 0x68;
const MIIC_HAT_COLOR_OFFSET = 0x69;
const MIIC_HAT_COUNT = 9;
const FAVORITE_COLOR_COUNT = 12;

/** Custom items a Mii Creator file selects on top of the base Mii. */
export type MiiAccessories = {
  /** Mii Creator hat ID, 1-9. */
  hatType: number;
  /** Favorite-color index (0-11) for the hat, or null to use the Mii's own. */
  hatColor: number | null;
};

/** Thrown for recognized-but-unsupported formats; message is user-facing. */
export class UnsupportedMiiFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnsupportedMiiFormatError";
  }
}

/**
 * Convert imported Mii bytes into a form FFL.js can consume. Legacy .miic
 * payloads are truncated to their valid FFLStoreData prefix (losing only the
 * extended cosmetics FFL cannot represent anyway). Bytes FFL already
 * understands — and unknown sizes, so FFL can raise its own error — pass
 * through untouched.
 */
export function normalizeMiiBytes(bytes: Uint8Array): Uint8Array {
  if (FFL_NATIVE_SIZES.has(bytes.length)) return bytes;

  if (MIIC_LEGACY_SIZES.has(bytes.length)) {
    return bytes.slice(0, FFL_STORE_DATA_SIZE);
  }

  if (bytes.length === MIIC_MODERN_SIZE) {
    throw new UnsupportedMiiFormatError(
      "This is a current-generation Mii Creator (.miic) export, which uses an " +
        "undocumented layout MiiTuber can't read yet. In Mii Creator, export " +
        "the Mii as an FFSD (.ffsd) file instead.",
    );
  }

  return bytes;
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

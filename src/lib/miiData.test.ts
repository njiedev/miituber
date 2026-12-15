import { parseLibrary, serializeLibrary } from "./avatarLibrary";
import { describe, expect, it } from "vitest";
import {
  normalizeMiiBytes,
  parseMiiImport,
  readMiiAccessories,
  UnsupportedMiiFormatError,
} from "./miiData";

function bytesOf(length: number): Uint8Array {
  return Uint8Array.from({ length }, (_, index) => index % 256);
}

describe("normalizeMiiBytes", () => {
  it.each([46, 47, 74, 76, 96])(
    "passes FFL-native %i-byte data through unchanged",
    (length) => {
      const bytes = bytesOf(length);
      expect(normalizeMiiBytes(bytes)).toBe(bytes);
    },
  );

  it.each([104, 106, 108])(
    "truncates a legacy %i-byte .miic to its 96-byte FFLStoreData prefix",
    (length) => {
      const bytes = bytesOf(length);
      const normalized = normalizeMiiBytes(bytes);

      expect(normalized.length).toBe(96);
      expect(Array.from(normalized)).toEqual(Array.from(bytes.subarray(0, 96)));
    },
  );

  it("rejects an unknown 128-byte .miic version with a user-facing error", () => {
    expect(() => normalizeMiiBytes(bytesOf(128))).toThrow(
      UnsupportedMiiFormatError,
    );
    expect(() => normalizeMiiBytes(bytesOf(128))).toThrow(/\.ffsd/);
  });

  it("leaves unknown sizes alone so FFL.js can report its own error", () => {
    expect(normalizeMiiBytes(bytesOf(88)).length).toBe(88);
    expect(normalizeMiiBytes(bytesOf(288)).length).toBe(288);
  });
});

describe("readMiiAccessories", () => {
  function miicWith(length: number, hatType: number, hatColor: number) {
    const bytes = new Uint8Array(length);
    bytes[0x68] = hatType;
    bytes[0x69] = hatColor;
    return bytes;
  }

  it.each([106, 108])("reads the hat from a %i-byte legacy .miic", (length) => {
    expect(readMiiAccessories(miicWith(length, 3, 0))).toEqual({
      hatType: 3,
      hatColor: null,
    });
    expect(readMiiAccessories(miicWith(length, 9, 12))).toEqual({
      hatType: 9,
      hatColor: 11,
    });
  });

  it("returns null without a known hat", () => {
    expect(readMiiAccessories(miicWith(108, 0, 4))).toBeNull();
    expect(readMiiAccessories(miicWith(108, 10, 4))).toBeNull();
    expect(readMiiAccessories(miicWith(108, 2, 13))).toEqual({
      hatType: 2,
      hatColor: null,
    });
  });

  it("ignores formats without Mii Creator custom data", () => {
    for (const length of [46, 96, 104, 128]) {
      expect(readMiiAccessories(miicWith(length, 3, 1))).toBeNull();
    }
  });
});

// Synthetic data only. Deliberately use different values for adjacent fields.
function creator(length = 128) {
  const data = new Uint8Array(length);
  data.set([length === 128 ? 4 : 7, 5]);
  data.set([
    91, 2, 17, 9, 0, 0, 72, 5, 4, 85, 7, 6, 12, 9, 11, 74, 3, 2, 53, 1,
    14, 7, 8, 9, 10, 255, 0, 6, 0, 1, 62, 3, 19, 15, 99, 1, 131, 255,
    255, 255, 88, 255, 7, 1, 5, 21, 2, 43, 3, 34, 12, 5, 4, 9, 6, 17, 8,
  ], 60);
  data.fill(255, 117);
  data[123] = 0;
  return data;
}

describe("Creator imports", () => {
  it("maps every Studio field without reducing the palette or modifying the file", () => {
    const data = creator();
    const parsed = parseMiiImport(data);
    expect(parsed.originalBytes).toEqual(creator());
    expect(parsed.omitted).toEqual([]);
    expect([...parsed.renderBytes]).toEqual([
      91, 2, 72, 5, 74, 3, 2, 53, 1, 14, 4, 85, 7, 6, 12, 9, 11,
      7, 8, 9, 10, 6, 1, 62, 3, 19, 15, 99, 1, 131, 88, 7, 1, 5, 21,
      2, 43, 3, 34, 12, 5, 4, 9, 6, 17, 8,
    ]);
  });

  it.each([132, 134, 135, 138, 140])("preserves all %i bytes through library reload", length => {
    const data = creator(length);
    Object.assign(data, { 85: 0, 97: 11, 98: 56, 99: 8, 117: 99, 120: 2, 130: 32 });
    const parsed = parseMiiImport(data);
    const saved = serializeLibrary([{
      id: "test", name: "Artist", createdAt: 0, thumbnailDataUrl: null,
      bytes: Array.from(parsed.originalBytes),
    }]);
    const restored = parseMiiImport(Uint8Array.from(parseLibrary(saved)[0].bytes));
    expect(restored).toEqual(parsed);
    expect(restored.accessories).toEqual({
      hatType: 9, hatColor: 11, hatCommonColor: 56, facePaint: 0,
      shirt: 2, pants: 99, rightEye: 32,
    });
  });

  it("recognizes packed paint, zero-based hats and the absent sentinel", () => {
    const data = creator();
    data[81] = 109;
    expect(parseMiiImport(data).renderBytes[17]).toBe(0);
    for (let id = 0; id < 9; id++) {
      data[99] = id;
      expect(parseMiiImport(data).accessories).toMatchObject({
        facePaint: 99, hatType: id + 1, hatColor: null,
      });
    }
    data[99] = 255;
    expect(parseMiiImport(data).accessories?.hatType).toBe(0);
  });

  it("reports unsupported extras without treating them as asset paths or colors", () => {
    const data = creator();
    Object.assign(data, { 99: 9, 101: 0, 120: 254, 124: 7 });
    const parsed = parseMiiImport(data);
    expect(parsed.omitted).toEqual(["hat", "accessory", "outfit", "shirt color"]);
    expect(parsed.accessories?.shirt).toBeUndefined();
    expect(parsed.accessories?.hatType).toBe(0);
  });

  it.each([[0, 8], [1, 7], [74, 2], [75, 100], [81, 110], [92, 20], [95, 2], [96, 132]])
    ("rejects invalid byte %i before rendering", (offset, value) => {
      const data = creator();
      data[offset] = value;
      expect(() => parseMiiImport(data)).toThrow(/\.ffsd/);
    });

  it("rejects truncated Creator input even when it matches a native length", () => {
    expect(() => parseMiiImport(creator().slice(0, 96), "test.MIIC")).toThrow(/\.ffsd/);
  });
});

import { describe, expect, it } from "vitest";
import {
  normalizeMiiBytes,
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

  it("rejects the 128-byte modern .miic with a user-facing error", () => {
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

import { describe, expect, it } from "vitest";
import { resourceProblem } from "./resourceSetup";

function withHeader(length: number) {
  const bytes = new Uint8Array(length);
  bytes.set([0x46, 0x46, 0x52, 0x41]);
  return bytes;
}

describe("first-run resource validation", () => {
  it("explains how to extract a ZIP before checking its size", () => {
    expect(resourceProblem(Uint8Array.of(0x50, 0x4b, 3, 4))).toContain(
      "Extract the ZIP, then choose AFLResHigh_2_3.dat",
    );
  });

  it("rejects a truncated or oversized file even with the right header", () => {
    expect(resourceProblem(withHeader(999_999))).toContain("too small");
    expect(resourceProblem(withHeader(16_000_001))).toContain("too large");
  });

  it("checks the header at the start of the selected byte range", () => {
    const bytes = withHeader(1_000_001);
    expect(resourceProblem(bytes.subarray(1))).toContain("FFRA");
  });

  it.each([1_000_000, 16_000_000])("allows %i bytes through to FFL", (size) => {
    expect(resourceProblem(withHeader(size))).toBeNull();
  });
});

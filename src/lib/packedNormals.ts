import type { CharModel, FFL } from "ffl.js";

// FFL.js requests signed bytes by default. Keep the module-wide override
// strictly inside synchronous model construction, before texture baking.
export function buildWithPackedNormals(ffl: FFL, build: () => CharModel): CharModel {
  ffl.module._FFLSetNormalIsSnorm8_8_8_8(false);
  try {
    return build();
  } finally {
    ffl.module._FFLSetNormalIsSnorm8_8_8_8(true);
  }
}

// One-based filenames and internal slots. MIIC byte 99 is zero-based.
// Only self-contained models from the verified revision reach GLTFLoader.
const hashes = [
  "0ca5a5d7df2056d95d74f880c8a18dbc3b1e414794e9794bf00ff7983ddcddfd",
  "4ff7b95fc423010919ee23e4a8d59fd160ccafa920a05b078d51edf4655f92c5",
  "c213cd98d1ed19351e83da504a44efbaf762c4e20ffb1eb25b03422adb6c8e2a",
  "c887885811fa6598a5c954e8a7585b6ba2c39215036345596c020150b94ba3d2",
  "727acc94fb51fe48f065e5563881a16c9a0a83fbc8468e317cc6fcd046fdb905",
  "59058a60c1f141879c80b33e5fe2abf84fdb710735ed9bef985d4bf590ead083",
  "ca07ce6cc5d754244a5683124ce3cbb37592f16801523ec0ed44616d6b912420",
  "af74e35fc35a9beadf8373ced065253b0d6b450f798b675bab6c389943a54aed",
  "094aff847b2b472b67025e955a96360236f6a396a59f6dfb4920f36d6ca5df0a",
  "e6d352d7308d4915a21321bd5c2907891a005ff7ce5716c7714fab4e9d96adca",
  "cee6db985d9edfdb1fdcb11bd629e0904b71619189f43e4d16ab752d634cb27f",
  "f342327b83c16588799c727d4d381de9040289ebf25f8a2b53b03bd3dd05b9ed",
  "ee27fdf794a30ccd4d6e0c5050d58fcd34e8fe74b271288ac762dde121d78327",
  "f81a33c8448abe2349c62d4e5cb2a6d33b647430b3938636f480377ffd400110",
  "7eed550b7ccceb2cea93cf511e7d70760be126ddf9a7977d29916ec5da706c1c",
  "f62dd9b417ed2c80b68df022d841742feab39654bb1ddd3abb4480f84bb14dce",
  "792878e48a34a7717957cbe283bc1c16f71b4cd854d0d7cf57731f34599e6b50",
  "f5d4f34ba7de783b3141be84d4deac90f55653c2d83f5d9a31bb9a29c2af4717",
  "6b40fb01d2e6c61827589cb834d1c1023ae940de583c5ef2290b229186cd99ca",
  "30c3be6a729ed9781e7f39cb46c5470fb0727ad95890b30c2c0d2a831e43fd28",
  "f8db2a7ff544871de59666702007b33de7e54d067d454c1a569b6180467cc944",
  "dc31064615e14542c315ca2cb1ce08919b1ceb15c9d96f5e23d2d5dd94210983",
  "c34c7cc9458805503dbc61ee38e35e72238651cf766aeed433c648b8a8a6163a",
  "b1ad89775c88167624bedeb182a018700761a80cc79192f498d78bf81a80ee3c",
  "5e7f87a8cf05196143acea1b510e1b2f149c76b46532c0311a87799dcdc8576b",
  "eb83fdd924effcd4d15969a138804549efdbbe73cdaaeb56eb0671b3ba8a8590",
  "9ed26b25eb837e6231129fb54a9b5c093b7c5a81da5292233565827bcccda499",
  "8c4ddadbbe6f60cbfe742b49a3a26ed0ab6f6892ed1d5f6975ce90b5cf4d413a",
  "419673952609d91c0db5c733ccb68710151b5dac1279e484e90fe79aeda18814",
  "3fed19b8b977765367f95d8f47d86e3f0d8a754c1aeb67ac1c689607e5c5bea9",
  "f704488db8b1a31b46b61fdd7642fb17313e2044d9c2177929fe28e9de58ef64",
  "5abf9fa0045e723f5e729ee98c3532058d8fac69306271250ca70da1a0e00cfe",
  "220d32e3305c4814a92ea5cbc8017b7e6dc31a6d1c0b053e9d523755501d4a0d",
  "460c28c3b21fc980fe37a0753222b8d56b1e0d587fed3e31127e0b71b09c880e",
  "e97a6e0bb6bbad4afd868d62f39ab62b19d81ef5425aa704b3d8aeae0bc1d5d6",
  "5e06c4e94370dfacd8eabd7b7878bad725387ea2a1a9541d2a70d06dae968ebb",
  "0986e7b98d263a9c407286e7f6d9034630ea3bc660273e5c92102556ccc2aef9",
  "2b5f6ff3afc0265f8be117ed968c4904def123726d1fdd248030188e062b7d18",
  "cae7b633b0199e7a64cf613debfb7abe961924fda696c6677f3b206285e90ecd",
  "b68e91350c6895b774065e64615ea2dad47aa9960352c3baaec41a8613dcb11d",
  "2cd668c17442e2a1292263d6b22171d253691ead32e7313bf66cece521bdfcb0",
  "72d846d4e78292de2de3b01ebb06051b78b294f31c333b4aa0fd38d7e0550c48",
  "98de77a12a8dca425f17aceeb79539b29f5aee9fa226b1d84f21fb864dfb3aa3",
  "a06bfb51dcdc8203d7b10f64f94156394fac7027d0e131dfc0216deccaf5e403",
  "6bb1dd94a894b0bea8e6df1095291b807f6ab98f3d2762b1bc85e18a5d597dfb",
  "df32f09c402e4fe4986776d3768edaa5813f88354fa4891955f7dbd6995c1d12",
  "03e36e75730218c7a449bb9860aa6f216566fa081a84c5155b2bd59187d8b67d",
  "41e4368a7f12f80644eb2619841f6a63ce519115166626313aa03d55e9731ef1",
  "617991da76939baaa6f297ee1e5246943344d893433b82e634071c1b038392e9",
  "8e62b8c023da0d97729dfe7ba210248bc31dc266362856aeb96e62dcdd047ab2",
  "66c2fe59eee3769563a1b43790430505349b97a9652186fb75f0d756cb1a222b",
  "33ad75e8ad3006b20ac2623cb68a63bf91c4fa4c137e4f290b604f643efd6c4f",
  "5dab77755e9785f4c3ef98facfb1f8c21f5d4e770795eefdad194b14ba675c0a",
];

export const MODERN_HAT_COUNT = hashes.length;

type Placement = { t: number[]; r: number[]; s: number[] };
type HatPack = { models: Map<number, ArrayBuffer>; placements?: Placement[] };
let session: HatPack = { models: new Map() };

export function localHat(slot: number) {
  return session.models.get(slot);
}

export function hatPlacement(hair: number) {
  return session.placements?.[hair];
}

async function digest(data: ArrayBuffer) {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  return Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
}

export async function updateHatPack(files: File[], refresh: () => Promise<void>) {
  const next: HatPack = { models: new Map() };
  for (const file of files) {
    if (file.size > 256 * 1024) throw new Error("Oversized hat file");
    if (file.name === "hat-model-info.json") {
      // Git checkouts can have either LF or CRLF. Verify before parsing.
      const text = (await file.text()).replace(/\r\n/g, "\n");
      if (next.placements || await digest(new TextEncoder().encode(text).buffer) !==
          "d7f80e6ece4bc7cfe9078f310d8a0e779b8c429f21024c5dabe6f565ff90c1ee") {
        throw new Error("Unrecognized hat placements");
      }
      next.placements = JSON.parse(text)[50].hatPos;
      continue;
    }
    const match = /^hat_(0[1-9]|[1-4]\d|5[0-2])\.glb$/i.exec(file.name);
    const slot = /^Test579\.glb$/i.test(file.name) ? 53 : Number(match?.[1]);
    if (!slot || next.models.has(slot)) throw new Error("Invalid hat file");
    const data = await file.arrayBuffer();
    if (await digest(data) !== hashes[slot - 1]) throw new Error("Unrecognized hat model");
    next.models.set(slot, data);
  }
  if (files.length && !next.models.size) throw new Error("Select hat models with placements");
  const missingPlacement = next.models.has(51) && !next.placements;
  if (missingPlacement) next.models.delete(51);
  const previous = session;
  session = next;
  try {
    await refresh();
    return { count: next.models.size, missingPlacement };
  } catch (error) {
    session = previous;
    throw error;
  }
}

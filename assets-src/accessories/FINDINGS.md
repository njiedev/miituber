# Mii Creator (.miic) custom items: findings

Ticket T370, 2026-12-13.

## Summary

- **Legacy `.miic` (106/108 bytes)**: the custom items are readable bytes, as guessed. Byte `0x68` is the hat ID (0 = none, 1-9) and `0x69` is the hat color (0 = the Mii's favorite color, otherwise favorite-color index + 1). MiiTuber now reads both and renders its own hat models.
- **Current `.miic` (128 bytes)**: still undecoded. The live editor's JavaScript and assets are behind Mii Creator's login (anonymous requests get `401`), and no public 128-byte sample exists. MiiTuber still rejects these files with the existing "export as .ffsd" message.
- **Hats**: 9 items, all hat or head pieces (no clothing in the legacy format). Astra (`gpt-6.3-astra`) rebuilt them in Blender from reference renders. Results are below.

## Where the format comes from

The live site at https://mii.nxw.pw serves only a landing page, a login page and a small router script to anonymous visitors. `/app` redirects to `/login`; `/dist/main.js` and `/assets/models/*` return `401`. Nothing was fetched past the login.

The public, archived open-source version of the editor ([datkat21/mii-creator](https://github.com/datkat21/mii-creator), `dev` branch, no license file) documents the legacy layout:

| Offset | Size | Field | Notes |
|---|---|---|---|
| `0x00-0x5F` | 96 | FFLStoreData | Standard 3DS/Wii U Mii, including CRC at `0x5E` |
| `0x60-0x67` | 8 | NfpStoreDataExtention | Switch-only colors and glasses type (FFL can't show these) |
| `0x68` | 1 | `extHatType` | 0 none, 1 Cap, 2 Beanie, 3 Top Hat, 4 Ribbon, 5 Bow, 6 Cat Ears, 7 Straw Hat, 8 Hijab, 9 Bike Helmet |
| `0x69` | 1 | `extHatColor` | 0 uses the favorite color; `n` uses favorite color `n-1` |
| `0x6A` | 1 | `extFacePaintColor` | Not used by MiiTuber |
| `0x6B` | 1 | `extShirtColor` | Not used by MiiTuber |

Sources: `src/external/mii-js/mii.ts` (constructor, `validate`, `decode`), `src/constants/Extensions.ts` (names and fit types), `src/class/3DScene.ts` (hat rendering).

### How the site renders hats

It loads `hat_N.glb`, parents it to the head model, offsets it by the head's FFL `partsTransform.hatTranslate`, and multiplies the hat's texture by the favorite color. Hats come in three fits:
- **Hat** (Cap, Beanie, Top Hat, Straw Hat, Bike Helmet) renders the head with FFL's flattened hat hair.
- **Head** (Ribbon, Bow, Cat Ears) keeps normal hair.
- **Bald** (Hijab) swaps in a bald hairstyle.

MiiTuber does the same. For the Bald fit it uses FFL's `FACE_ONLY` flag instead of rewriting the hair byte, since the hijab covers the head anyway.

## MiiTuber implementation

- `src/lib/miiData.ts`: `readMiiAccessories()` reads the hat from 106/108-byte files and ignores unknown IDs.
- `src/lib/accessories.ts`: the hat catalog, the FFL model flag per fit, and `attachAccessories()` (load the GLB, tint it, attach at `hatTranslate`).
- `src/lib/fflRenderer.ts`, `scene.ts`, `miiThumbnail.ts`: pass the accessories through, so the workspace and library thumbnails both show hats, and shading-style rebuilds keep them.
- `src/main.ts`: the library now stores the imported file's own bytes, not the 96-byte truncation, so hat bytes survive. Avatars imported before this change have already lost their hat bytes and need re-importing.
- `public/accessories/hat_1..9.glb`: our own models, about 400 KB total.
- `assets-src/accessories/build_hats.py` regenerates them: `blender -b --factory-startup -P assets-src/accessories/build_hats.py`.

## Astra's recreation: accuracy

Astra (`gpt-6.3-astra`, high effort, via `delegate_task`) received only reference renders of each original (front, side, back and three-quarter views), their measured bounds, and the coordinate and color rules. It did not get the original files. It wrote one procedural Blender script that builds all nine and checked its own work with renders. It reported about 10 minutes of work.

![Reference (left) vs MiiTuber's Astra-built models (right)](hat-comparison.jpg)

Silhouette check (same camera, pixel extents of the rendered shape, reference vs ours):

| Hat | Verdict |
|---|---|
| 1 Cap | Very close: panel seams, button and visor all present. Visor corners slightly squarer. |
| 2 Beanie | Close after a fix (see below): knit stitches and ribbed cuff match. The stitch pattern is a bit denser. |
| 3 Top Hat | Near-identical; band and bevels slightly smoother. |
| 4 Ribbon | Close; folds more angular. |
| 5 Bow | Close after a fix: 159x79 px vs 160x80 px front-on. |
| 6 Cat Ears | Outline and spacing match; the side view is fuller and the inner-ear shading differs. |
| 7 Straw Hat | Near-identical. |
| 8 Hijab | Weakest. Outer shape and neck flare match, but the face opening is deeper and sharper over the forehead. |
| 9 Bike Helmet | Very close: shell, vents and rim. |

Overall: 6 of 9 are hard to tell apart from the originals at a glance, 2 are close with visible differences (Cat Ears, Hijab), and none are wrong in kind.

Two caveats:
- **The bounding-box match is automatic.** Astra's script scales every mesh to fill the target box exactly, so bounds matching to 0.01 units shows the scaling worked, not that the modeling was accurate. Judge accuracy from the renders.
- **My error, not Astra's.** The original beanie and bow meshes contain hidden geometry, so the bounds I measured and handed over were larger than what's visible. Astra followed them, which made the first beanie about 29% too tall and the bow too fat. I re-measured the visible extents from the reference renders and changed those two entries in `BOUNDS` and `compare.py`. Afterwards the beanie silhouette matches within 1 px.

Reference renders of the original models are not committed (they depict third-party assets); only the comparison sheet is.

## Not verified / open

- **In-app check not done.** No FFL resource file (`AFLResHigh_2_3.dat`) is on the build machine, so hats were checked in Blender and by unit tests, not on a rendered Mii. Still to check: placement on real heads and tint under each shading style.
- **128-byte `.miic` files.** Decoding them needs sample exports from someone logged in to Mii Creator: the same Mii saved twice, then once per single change (hat on and off, hat color, each accessory or clothing item). Diffing those files byte by byte (for example `cmp -l a.miic b.miic`) would show which offsets each change touches. One untested idea: the name at `0x28` lines up with a Switch CharInfo (FFL.js can read 88-byte NX CharInfo) starting at `0x18`. The current editor also advertises clothing and accessories beyond hats, which aren't covered here.
- **Not handled:** face paint color, shirt color, and the extended Switch colors.

# Mii Creator import compatibility

The library stores the original bytes, including metadata and unknown values. Import preview, thumbnail regeneration and workspace load derive the same 46-byte Mii Studio record and cosmetics from those bytes. Shading changes reuse that record. Exporting FFSD in Creator can reduce colors and remove effects.

## Formats

- **128 bytes, version 4** was checked against four local platform-5 exports. Two matching FFSD exports also passed a separate byte-for-byte conversion check. MiiTuber uses the richer Studio palette, so FFSD and Creator renders can differ.
- **132, 134, 135, 138 or 140 bytes, versions 5–7** use the shared prefix and available extension fields. Support is experimental. Windows testing covered six new 140-byte v7 exports from Mii Creator. Tests for v5 and v6 use generated records. The size and version checks do not establish provenance. Other Creator sizes and versions get an FFSD fallback message.
- **104, 106 or 108 bytes** use the legacy FFSD prefix at 0–95. Bytes 96–103 are retained without applying the extended palette. When present, 104 selects hat 1–9 and 105 selects favorite color 1–12 (0 inherits). Bytes 106–107 are retained without interpretation.
- There is no asset fetch from Creator. A missing or unrecognized item cannot select an arbitrary local file or URL.

## Modern byte catalog

Offsets are decimal and inclusive. Fields in a row follow byte order. Optional colors and items use 255 for absent. Standard common colors are 0–99. Invalid required render fields stop import before FFL. Unsupported optional effects are preserved and the import dialog lists omissions.

| Offset | Field | Handling |
| --- | --- | --- |
| 0–1 | Version, origin platform | Validate version and platform 0–6 |
| 2–9, 10–19 | Author ID, creation ID | Preserve |
| 20–39, 40–59 | Creator, nickname (UTF-16LE) | Preserve. Library name defaults to the filename |
| 60–61 | Beard color, type | Render |
| 62–65 | Birth day, month, two-byte year | Preserve |
| 66 | Build | Render |
| 67 | Eye aspect | Render |
| 68–74 | Brow aspect, color, rotation, size, type, X, Y | Render |
| 75–80 | Iris color, eye rotation, size, type, X, Y | Render |
| 81 | Skin | Render 0–9. Values 10–109 select paint 0–99 over skin 0 and override byte 85 |
| 82–84 | Makeup, face shape, wrinkles | Render |
| 85 | Face paint | Tint the face, forehead, nose and exposed skin on supported bodies |
| 86–89 | Favorite flag, favorite color, font region, gender | Render color and gender. Preserve flag and region |
| 90–93 | Glasses color, size, type, Y | Render types 0–19 |
| 94–96 | Hair color, flip, style | Render styles 0–131 |
| 97–99 | Hat favorite color, common color, type | Common overrides favorite 0–11, then inherit. Read IDs 0–52. The standard build has 47 models and reports missing styles |
| 100 | Height | Render |
| 101 | Accessory ID | Render supported models for 138- and 140-byte files. Preserve earlier values |
| 102–105 | Mole size, enabled, X, Y | Render |
| 106–110 | Mouth aspect, color, size, type, Y | Render |
| 111–113 | Mustache size, type, Y | Render with beard color |
| 114–116 | Nose size, type, Y | Render |
| 117–122 | Pants color, personality, region move, shirt color, special, transferred | Tint stock pants and shirt. Preserve other metadata |
| 123 | Sclera mode | 0 white, 1 both, 2 viewer left, 3 viewer right. Tint with each iris color unless primary is black (8) and personality differs from 24 |
| 124-125 | Outfit, shoe color | Preserve the outfit ID. The rounded body supports shoe colors. Original has no separate shoe material |
| 126-127 | Secondary, tertiary hat colors | Apply common colors on covered green and blue channels of layered masks. Preserve unused values |
| 128 | Mouth rotation | 1-7 in eight-degree steps around 4. Zero and missing use neutral |
| 129 | Hair-tip color | Render common colors 0-99 on the hair mesh before lighting |
| 130 | Alternate iris | Apply on viewer right in unmirrored expression masks |
| 131 | Eye shine | 0 disabled, 1–14 built-in shapes or custom overrides. Preserve unknown styles |
| 132 | Outfit variant | Preserve the variant, including zero |
| 133-134 | Hair-tip X and Y | Tilt the gradient left/right and front/back. Range 1-7. Missing or zero axis defaults both to 4 |
| 135–138 | Accessory primary, secondary, tertiary colors and variant | Apply supported colors. Preserve the variant |
| 139 | Reserved, unknown purpose | Preserve |

No distinct **FacePin** record, image layer, or pin coordinates were identifiable in the examined files or field definitions. Face paint is a flat palette color. The eye controls describe built-in shapes and colors. Arbitrary eye art, hair meshes, stickers and external accessory models are not reconstructed. Hat fit depends on the hairstyle and local geometry.

Field references include OpenMii's [layout and bounds](https://github.com/AnonymousUser98/OpenMii/blob/12032c55cfa3f05a5bef5e07cd5e1a54b8ac71b8/src/app/mii/formats/ffsd-miic.js), [length handling and packed paint](https://github.com/AnonymousUser98/OpenMii/blob/12032c55cfa3f05a5bef5e07cd5e1a54b8ac71b8/src/app/mii/mii.js), [palette](https://github.com/AnonymousUser98/OpenMii/blob/12032c55cfa3f05a5bef5e07cd5e1a54b8ac71b8/src/app/mii/colors.js), [hat indexing](https://github.com/AnonymousUser98/OpenMii/blob/12032c55cfa3f05a5bef5e07cd5e1a54b8ac71b8/src/app/renderer/mii-model.js) and [FFL.js Studio conversion](https://github.com/ariankordi/FFL.js/blob/v2.2.2/ffl.js).

## Built-in models and outfits

A new profile starts with **Original**. Choose **Avatar → Body model** to switch to **Miitomo-inspired**. Original includes Classic, City jacket and Plaza tunic. The standard build contains 47 modern hat models and 16 body accessories. It uses approximations for eye shine. Creator outfits require separate textures that are absent from the standard build. The import preview identifies unsupported items and preserves their IDs.

The .miic format stores choices and colors. It does not carry the corresponding body models, clothing textures or hat meshes. The library regenerates portraits when the body or shading changes. The first-run Mii resource remains separate.

For local rendering comparisons, the build can take a previously verified reference set through the MIITUBER_CREATOR_ARCHIVE environment variable. The file stays outside the repository. The build and the app check its SHA-256 digest. CI rejects this option. The comparison set provides five additional bodies, 56 base outfits with 29 alternates, 53 hats with placement data and 14 eye shine masks. Keep these private comparison files out of distributed builds.

## Rendering limits

For modern Creator records (v4-7) using the Wii U style, turning off high-precision geometry uses the half-precision positions and texture coordinates from OpenMii’s compressed resource. It uses a specular exponent of 2 for Blinn shading, including built-in cap hairstyles 34 and 57. At 512 pixels, facial features use OpenMii's mask grid spacing. The corrections apply only to the head. Other shading styles, FFSD and legacy imports keep their existing behavior.

On Windows, high-precision Creator geometry starts on. Under **Avatar → Creator rendering**, toggle it to compare full precision and half precision for Wii U and Toon. The existing setup picker accepts compatible FFRA files regardless of filename. The compressed ARFF variant of `FFLResHigh.dat` is incompatible with this FFL.js build. Renaming it will not convert it.

OpenMii is an unofficial comparison renderer. Small lighting differences remain, and the installed resource can supply different patterns and contrast for the two built-in caps. Matching an official export requires the same resource, camera and lighting.

OpenMii uses [separate channels for sclera and iris](https://github.com/AnonymousUser98/OpenMii/blob/12032c55cfa3f05a5bef5e07cd5e1a54b8ac71b8/src/app/renderer/ffl/char-model.js#L290-L312). Its [shine control](https://github.com/AnonymousUser98/OpenMii/blob/12032c55cfa3f05a5bef5e07cd5e1a54b8ac71b8/src/app/editor/tabs/eyes-tab.js#L88-L115) is toon-only. MiiTuber applies shine across all shading styles, using the [eye shape origins](https://github.com/AnonymousUser98/OpenMii/blob/12032c55cfa3f05a5bef5e07cd5e1a54b8ac71b8/src/app/renderer/ffl/face-builder.js#L845-L1043) for neutral eyes and identical copies. In the standard expression set, surprise uses the default anchor for texture 61. Nonstandard replacements fall back to measured iris coverage. Closed replacement eyes and neutral shapes with no anchor receive no shine. Mouth rotation follows the [face grid transform](https://github.com/AnonymousUser98/OpenMii/blob/12032c55cfa3f05a5bef5e07cd5e1a54b8ac71b8/src/app/renderer/ffl/face-builder.js#L728-L776) on the FFL mouth quad. Expression-specific rotation overrides are unverified.

The gradient follows OpenMii's [direction controls](https://github.com/AnonymousUser98/OpenMii/blob/12032c55cfa3f05a5bef5e07cd5e1a54b8ac71b8/src/app/shaders/wiiu-shader.js#L134-L160) and [hair pigment interpolation](https://github.com/AnonymousUser98/OpenMii/blob/12032c55cfa3f05a5bef5e07cd5e1a54b8ac71b8/src/shaders/wiiu/wiiu.frag.glsl#L251-L264).

## Modern Creator hats

OpenMii's [hat picker](https://github.com/AnonymousUser98/OpenMii/blob/12032c55cfa3f05a5bef5e07cd5e1a54b8ac71b8/src/app/editor/tabs/hat-tab.js) lists 53 entries in the tested revision. Byte 99 selects a zero-based entry. The first nine have built-in approximations, in order: cap, beanie, top hat, ribbon, bow, cat ears, straw hat, pot and bike helmet. Legacy ID 8 remains a hijab with no hair. The separate accessory field and hairstyles 34 and 57 do not select a hat file.

This build reads the hat, body accessory and outfit from the imported file. It ignores saved picker overrides. Imported bytes and previous overrides remain intact. To change a look, update the design in Creator and import the new file.

The standard build uses the built-in models. Hat IDs 10, 15, 17, 21, 29 and 52 and body accessory ID 2 are unavailable. Missing models keep the original hair and appear in the import warning. Models mirror with hair. Ribbon and bow use the head origin. Indices 9, 10, 15, 16, 19 and 21 use the hat anchor plus the height of the hair. Other hats use the hat anchor. Fitted styles use flattened hair. Large hairstyles can obscure clip-ons, including in OpenMii.

Favorite blue uses 10, 72, 188 on modern hats. Missing secondary and tertiary dyes normally adjust primary HSL lightness by −0.15 and +0.15. Secondary defaults to white on indices 25, 29, 50 and 52. Index 52 defaults to brown trim. The first nine have no tertiary coverage. Indices 49 and 51 include hair-colored pieces that follow the hair pigment and gradient. On hairstyle 30 the former uses skin and the latter hides its hair piece.

Modern hats use Wii U lighting except in Toon, where they use Toon cap lighting. Other styles still shade the head separately. Geometry and lighting comparisons use the unofficial OpenMii renderer. The Windows import checks also use real Creator exports.

## Eye shine overrides

In Avatar, use Load PNGs to select one or more 64 by 64 PNG files named `eyeShine_1.png` through `eyeShine_14.png` (up to 64 KiB each). Use opaque grayscale or red masks. The red channel controls highlight coverage. Slot 0 is ignored. Each selection updates only the numbered slots it contains. Reset clears all overrides. Invalid selections leave the prior set intact.

Only the coverage bytes are saved in local browser storage. They apply across avatars on this installation. Missing styles use the built-in shapes. Existing saved thumbnails retain their previous appearance. The public OpenMii Toon renderer and the available MiiTuber lighting styles differ, so matching masks do not imply identical exported heads.

### Optional Toon lighting

Toon uses two lighting levels, part-specific rims and a hair highlight. The comparison target is the unofficial OpenMii renderer at the revision linked above. The head uses half-precision positions and UVs, packed FFL normals and OpenMii's mask grid spacing. Original and Miitomo-inspired bodies retain Wii U lighting. For modern records the native geometry option above also applies to Toon, keeping FFRA positions, UVs and full packed normal directions. The native Toon mask writes depth to resolve overlapping features in side views. Full precision can change which side of a lighting boundary a pixel falls on. Wii U remains the default. For matched eye highlights, load the corresponding local PNG masks. The built-in shapes are approximations.

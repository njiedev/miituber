# Mii Creator import compatibility

The library stores the original bytes, including metadata and unknown values. Import preview, thumbnail regeneration and workspace load derive the same 46-byte Mii Studio record and cosmetics from those bytes. Shading changes reuse that record. Exporting FFSD in Creator can reduce colors and remove effects.

## Formats

- **128 bytes, version 4** was checked against four local platform-5 exports. Two matching FFSD exports also passed a separate byte-for-byte conversion check. MiiTuber uses the richer Studio palette, so FFSD and Creator renders can differ.
- **132, 134, 135, 138 or 140 bytes, versions 5–7** use the shared prefix and available extension fields. Support is experimental, tested with synthetic data. The size and version checks do not establish provenance. Other Creator sizes and versions get an FFSD fallback message.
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
| 85 | Face paint | Tint face background, forehead and nose before makeup |
| 86–89 | Favorite flag, favorite color, font region, gender | Render color and gender. Preserve flag and region |
| 90–93 | Glasses color, size, type, Y | Render types 0–19 |
| 94–96 | Hair color, flip, style | Render styles 0–131 |
| 97–99 | Hat favorite color, common color, type | Common overrides favorite 0–11, then inherit. Map 0–8 to the existing cap, beanie, top hat, ribbon, bow, cat ears, straw hat, hijab and bike helmet. Other IDs omitted |
| 100 | Height | Render |
| 101 | Accessory ID | Preserve. Meaning in pre-138 exports uncertain |
| 102–105 | Mole size, enabled, X, Y | Render |
| 106–110 | Mouth aspect, color, size, type, Y | Render |
| 111–113 | Mustache size, type, Y | Render with beard color |
| 114–116 | Nose size, type, Y | Render |
| 117–122 | Pants color, personality, region move, shirt color, special, transferred | Tint stock pants and shirt. Preserve other metadata |
| 123–125 | Sclera, outfit, shoe color | Preserve. Stock body has no separate shoe material |
| 126–127 | Secondary, tertiary hat colors | Preserve. Local hats have a single tint |
| 128–131 | Mouth rotation, hair-tip color, alternate iris color, eye shine | Render alternate iris on the character's right in FFL expression masks. Preserve the remaining effects |
| 132–134 | Outfit variant, hair-tip X and Y | Preserve when present |
| 135–138 | Accessory primary, secondary, tertiary colors and variant | Preserve when present |
| 139 | Reserved, unknown purpose | Preserve |

No distinct **FacePin** record, image layer, or pin coordinates were identifiable in the examined files or field definitions. Face paint is a flat palette color. The eye controls describe built-in shapes and colors. Arbitrary eye art, hair meshes, gradient tips, stickers and external accessory models are not reconstructed. Hat fit depends on the hairstyle and local geometry.

Field references include OpenMii's [layout and bounds](https://github.com/AnonymousUser98/OpenMii/blob/12032c55cfa3f05a5bef5e07cd5e1a54b8ac71b8/src/app/mii/formats/ffsd-miic.js), [length handling and packed paint](https://github.com/AnonymousUser98/OpenMii/blob/12032c55cfa3f05a5bef5e07cd5e1a54b8ac71b8/src/app/mii/mii.js), [palette](https://github.com/AnonymousUser98/OpenMii/blob/12032c55cfa3f05a5bef5e07cd5e1a54b8ac71b8/src/app/mii/colors.js), [hat indexing](https://github.com/AnonymousUser98/OpenMii/blob/12032c55cfa3f05a5bef5e07cd5e1a54b8ac71b8/src/app/renderer/mii-model.js) and [FFL.js Studio conversion](https://github.com/ariankordi/FFL.js/blob/v2.2.2/ffl.js).

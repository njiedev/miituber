"""uv run --with pillow python -I assets-src/accessories/compare.py REF_DIR"""

import io
import json
import struct
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

root = Path(__file__).resolve().parent
dest = root / "renders"
ref = Path(sys.argv[1])
ids = list(map(int, sys.argv[2:])) or list(range(1, 10))
size = 264 if sys.argv[2:] else 384
rows = json.loads((ref / "spec.json").read_text())
# The source beanie and bow carry hidden geometry; build_hats.py targets the
# extents measured from their reference silhouettes instead.
VISIBLE_BOUNDS = {
    2: [[-29.54, 29.8, -40.0], [29.54, 79.0, 28.4]],
    5: [[21.4, 45.9, -21.2], [30.0, 63.1, 21.2]],
}
canvas = Image.new("RGB", (size * 6 + 10, len(ids) * (size + 2) + 42), "#191a20")
draw = ImageDraw.Draw(canvas)
for i, view in enumerate(["Front", "Side", "Three-quarter"] * 2):
    draw.text(
        (size * i + size / 2 + (10 if i >= 3 else 0), 21),
        ("Reference" if i < 3 else "MiiTuber") + "   /   " + view,
        font=ImageFont.load_default(size=17),
        fill="white",
        anchor="mm",
    )
print("ID | Spec min / max | GLB min / max | Original / Export")
for y, k in enumerate(ids):
    spec = rows[k - 1]
    name = f"hat_{k}"
    data = (root.parents[1] / "public/accessories" / f"{name}.glb").read_bytes()
    length = struct.unpack_from("<I", data, 12)[0]
    g = json.loads(data[20 : 20 + length])
    buf = data[28 + length :]
    assert len(g["nodes"]) == len(g["meshes"]) == len(g["materials"]) == len(g["images"]) == 1
    assert g["nodes"] == [{"mesh": 0, "name": name}]
    assert g["images"][0]["mimeType"] == "image/png"
    assert g["materials"][0].get("alphaMode", "OPAQUE") == "OPAQUE"
    png = g["bufferViews"][g["images"][0]["bufferView"]]
    start = png.get("byteOffset", 0)
    with Image.open(io.BytesIO(buf[start : start + png["byteLength"]])) as texture:
        assert max(texture.size) <= 256
        red, green, blue = texture.convert("RGB").split()
        assert red.tobytes() == green.tobytes() == blue.tobytes()
    assert g["materials"][0].get("emissiveFactor", [0, 0, 0]) == [0, 0, 0]
    (prim,) = g["meshes"][0]["primitives"]
    acc = g["accessors"][prim["attributes"]["POSITION"]]
    bv = g["bufferViews"][acc["bufferView"]]
    points = list(struct.iter_unpack("<3f", buf[bv["byteOffset"] : bv["byteOffset"] + bv["byteLength"]]))
    bounds = [[round(op(axis), 2) for axis in zip(*points)] for op in (min, max)]
    expected = VISIBLE_BOUNDS.get(k, [spec["bbox_min"], spec["bbox_max"]])
    tris = g["accessors"][prim["indices"]]["count"] // 3
    assert bounds == expected and tris <= spec["triangles_original"] * 2
    assert tris == json.loads((dest / f"{name}.json").read_text())["triangles"]
    print(k, expected, bounds, spec["triangles_original"], tris, sep=" | ")
    for i, v in enumerate(["front", "side", "top34"] * 2):
        src = (ref if i < 3 else dest) / f"{name}_{v}.png"
        canvas.paste(
            Image.open(src).resize((size, size), Image.Resampling.LANCZOS),
            (i * size + (10 if i >= 3 else 0), 42 + y * (size + 2)),
        )
    draw.text((10, 52 + y * (size + 2)), f"{k}   {spec['name']}", font=ImageFont.load_default(size=16))
canvas.save(dest / "compare_sheet.png")

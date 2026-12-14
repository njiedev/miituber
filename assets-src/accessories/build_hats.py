"""Generate MiiTuber accessories from measured silhouettes.

Run with blender -b --factory-startup -P assets-src/accessories/build_hats.py
Optional arguments after -- select hat numbers. The source uses glTF axes
throughout. The conversion to Blender axes happens only at mesh creation.
"""

import sys
from collections import Counter
from math import asin, cos, pi, radians, sin, sqrt, tau
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

OUT = Path(__file__).resolve().parents[2] / "public/accessories"
BOUNDS = [
    ((-28.87, 31.03, -36.11), (28.87, 73.25, 44.74), 1546),
    # Beanie and bow: the source meshes carry hidden geometry, so their raw
    # bounding boxes overstate the visible shape. These use the extents
    # measured from the reference silhouettes instead.
    ((-29.54, 29.8, -40.0), (29.54, 79.0, 28.4), 854),
    ((-44.16, 26.28, -53.25), (44.16, 76.50, 47.25), 952),
    ((-31.65, 47.11, -16.71), (31.65, 58.73, 16.71), 144),
    ((21.4, 45.9, -21.2), (30.0, 63.1, 21.2), 294),
    ((-35.92, 39.90, -19.35), (35.92, 78.13, 10.98), 212),
    ((-49.26, 21.33, -51.99), (49.26, 71.33, 46.16), 1336),
    ((-35.34, -18.78, -42.01), (35.34, 71.78, 25.41), 1756),
    ((-31.51, 31.16, -39.50), (31.51, 73.38, 28.97), 2464),
]


def V(p):
    verts.append(Vector(p))
    return len(verts) - 1


def face(ids, paint=255, smooth=True, flip=False):
    uv = paint if isinstance(paint, list) else [swatch(paint)] * len(ids)
    faces.append(tuple(reversed(ids)) if flip else tuple(ids))
    texcoords.extend(uv[::-1] if flip else uv)
    shading.append(smooth)


def swatch(value):
    if value not in palette:
        i = 16 * len(palette)
        atlas[:16, i : i + 16] = value
        palette[value] = ((i + 8) / 256, 8 / 256)
    return palette[value]


def strip(a, b, paint=255, smooth=True, flip=False, closed=True):
    n = len(a)
    for i in range(n - int(not closed)):
        j = (i + 1) % n
        col = paint(i, n) if callable(paint) else paint
        face([a[i], a[j], b[j], b[i]], col, smooth, flip)


def disk(a, paint=255, up=True):
    face(a, paint, False, not up)


def tilt(y, z, angle):
    s, c = sin(radians(angle)), cos(radians(angle))
    return lambda x, h, d: (x, y + c * h + s * d, z - s * h + c * d)


def ring(n, T, h, w, d, offset=0):
    return [V(T(w * sin(tau * i / n), h, d * cos(tau * i / n) + offset)) for i in range(n)]


def lathe(T, n, profile, base=75, top=255):
    # Entries give height, lateral and longitudinal radii, then
    # optionally the shade of the incoming strip and center offset.
    prev = None
    for h, w, d, *args in profile:
        row = ring(n, T, h, w, d, args[1] if len(args) > 1 else 0)
        if prev is None:
            if base is not None:
                disk(row, base, False)
        else:
            strip(prev, row, args[0] if args else 255)
        prev = row
    if top is not None:
        disk(row, top)
    return row


def tile(repeats, v0, v1, shift=0):
    def mapping(i, n):
        a, b = i * repeats / n + shift, (i + 1) * repeats / n + shift
        return [(a, v0 / 256), (b, v0 / 256), (b, v1 / 256), (a, v1 / 256)]

    return mapping


def cap():
    T = tilt(37.8, -3.55, 12)
    n = 72
    # Six gores. Match the angular width of the seams to the crown.
    atlas[32:, 120:136] = 96
    rows = []
    for h, w, d in [
        (0, 28.75, 33.3),
        (3, 28.86, 33.45),
        (10, 28.8, 32.5),
        (15, 27.4, 30.8),
        (19, 25.5, 28.8),
        (23, 23, 25.7),
        (27, 19.5, 21.9),
        (30, 15.8, 17.1),
        (32.5, 10.7, 11.3),
        (34, 5.7, 6.2),
        (34.4, 2.5, 2.6),
    ]:
        row = []
        for i in range(n):
            a = tau * i / n
            # Concentrate samples at the visor ends to resolve the curve.
            if min(i, n - i) in (9, 10, 11):
                a = (1 if i < n / 2 else -1) * radians({9: 46, 10: 53, 11: 58}[min(i, n - i)])
            # Forehead edge follows the exact arch of the visor.
            x, y, z = T(w * sin(a), h, d * cos(a))
            if cos(a) > 0.4999 and h < 19:
                t = asin(min(1, abs(sin(a)) / sin(pi / 3)))
                weight = (1 - h / 19) ** 1.45
                x += weight * (25.35 * sin(t) - 28.75 * abs(sin(a))) * (1 if i < n / 2 else -1)
                y += weight * (41.27 + 14.05 * cos(t) - T(0, 0, 33.3 * cos(a))[1])
                z += weight * (12.7 + 11.25 * cos(t) - T(0, 0, 33.3 * cos(a))[2])
            row.append(V((x, y, z)))
        if rows:
            strip(rows[-1], row, tile(6, 75, 190))
        rows.append(row)
    disk(rows[-1])
    inner = ring(n, T, 10, 25, 26)
    strip(rows[0], inner, 82, False, True)
    disk(inner, 127, False)
    lathe(T, 24, [(33.9, 4.5, 4.5), (34.6, 4.5, 4.5), (35.7, 2.7, 2.7), (36.1, 0.9, 0.9)])
    layers = []
    for f in [0, 0.05, 0.41, 0.75, 1]:
        lo, hi = [], []
        for i in range(-12, 13):
            x, y, z = verts[rows[0][i]]
            t = asin(min(1, abs(x) / 25.35))
            z += f * (13.8 + 30.94 * cos(t) ** 0.82 - z)
            lo.append(V((x, y, z)))
            hi.append(V((x, y + 2.95, z)))
        if layers:
            pl, ph = layers[-1]
            strip(pl, lo, 104, False, False, False)
            strip(ph, hi, 92 if f == 0.05 else 255, True, True, False)
            for j in (0, -1):
                face([pl[j], lo[j], hi[j], ph[j]], 94, False, j == -1)
        layers.append((lo, hi))
    strip(lo, hi, 245, True, False, False)
    strip(layers[0][0], layers[0][1], 94, False, True, False)


def beanie():
    # Each eighth of the dome has a ladder of paired diagonal stitches.
    # The cuff shares the tile and repeats four ribs per column.
    atlas[22:48] = np.where(np.arange(256) % 64 < 32, 122, 255)
    atlas[48:62] = 122
    Y, X = (np.mgrid[:1024, :1024] + 0.5) / 4
    stitches = np.zeros_like(X, dtype=bool)
    for i in range(7):
        for side in (-1, 1):
            y = 81 + i * 25.8 + 5.7 * side
            width = 1.31 + i * 0.18
            dx, dy = (X - 128) / width - side * 15, Y - y
            t = np.clip((dx * side * 11 + dy * 5) / (121 + 25), -1, 1)
            mask = ((dx - side * 11 * t) / 12) ** 2 + ((dy - 5 * t) / 4.9) ** 2 < 1
            stitches |= mask
    values = np.where(stitches, 122, 255).reshape(256, 4, 256, 4).mean((1, 3))
    atlas[62:] = values[62:]
    T = tilt(26.68, -4.3, 13)
    n = 48
    rim = ring(n, T, 0, 28.65, 34.1)
    cuff = ring(n, T, 10.6, 29.55, 35.6)
    strip(rim, cuff, tile(8, 25, 47, 0.25))
    lip = ring(n, T, 12.5, 28.4, 34.1)
    strip(cuff, lip, 122)
    prev = lip
    v0 = 60
    for h, w, d, dz, v1 in [
        (15, 28.1, 33.9, 0, 64),
        (19, 27.1, 32.5, 0, 77),
        (24, 26, 31.4, 0, 95),
        (30, 23.7, 29, 0.2, 118),
        (36, 20.7, 25.6, 0.6, 143),
        (41, 17, 21.3, 1, 167),
        (45, 13, 16.8, 1.6, 189),
        (48, 9.8, 12.6, 2.3, 209),
        (51, 5, 6.2, 2.7, 233),
        (53, 0.2, 0.4, 2.8, 252),
    ]:
        row = ring(n, T, h, w, d, dz)
        strip(prev, row, tile(8, v0, v1, 0.5))
        prev, v0 = row, v1
    disk(row, 122)
    inner = ring(n, T, 0, 22, 24)
    strip(rim, inner, 120, False, True)
    crown = ring(n, T, 11, 20, 22)
    strip(inner, crown, tile(8, 25, 47, 0.25), True, True)
    disk(crown, 118, False)


def top_hat():
    T = tilt(36.5, -3, 11.5)
    n = 28

    # Broad curled brim with shallow scallop at the sides.
    def brim(w, d, h):
        return [
            V(T(w * sin(a), h - 2.5 * cos(a) ** 2, d * cos(a))) for a in (tau * i / n for i in range(n))
        ]

    inner = ring(n, T, -2.8, 29, 31)
    disk(inner, 173, False)
    prev = inner
    for w, d, h, shade in [
        (39, 44, -1.5, 173),
        (44, 51, -0.1, 173),
        (44.2, 51.2, 1, 250),
        (42.9, 50, 1.85, 255),
        (37, 42, 1.5, 255),
    ]:
        row = brim(w, d, h)
        strip(prev, row, shade)
        prev = row
    foot = ring(n, T, 1.45, 30.4, 32.6)
    strip(prev, foot)
    prev = foot
    for h, w, d, shade in [
        (1.48, 30.98, 33.25, 75),
        (2.8, 31.1, 33.4, 92),
        (5.45, 30.98, 33.3, 73),
        (5.6, 30.6, 33, 65),
        (5.6, 29.85, 32, 65),
        (6.4, 29.85, 32, 255),
        (7, 29.8, 32, 255),
        (8.6, 29.6, 31.9, 255),
        (12, 29.7, 32.2, 255),
        (28, 31, 33.6, 255),
        (31.7, 31.5, 34, 255),
        (34.3, 31.7, 34.25, 255),
        (35.4, 30.9, 33.2, 255),
        (36.3, 28.6, 31, 255),
    ]:
        row = ring(n, T, h, w, d)
        strip(prev, row, shade)
        prev = row
    disk(row)


def straw():
    T = tilt(33.45, -3, 14)
    n = 32
    # Cross-section wraps from the inner wall around the brim to the crown.
    lathe(
        T,
        n,
        [
            (11, 26, 29),
            (9, 27.2, 30, 245),
            (8.1, 27.4, 30.3, 25),
            (2, 28.6, 31, 20),
            (1.8, 28.9, 31.2, 245),
            (0.3, 29, 31.4),
            (0, 29.5, 31.7, 172),
            (0, 48.7, 50.1, 172),
            (0.55, 49.1, 50.4),
            (1.3, 49.3, 50.65),
            (2.5, 49, 50.4),
            (3.35, 48.5, 50),
            (3.2, 30, 32.4),
            (3.3, 28.9, 32),
            (3.6, 28.9, 31.9, 16),
            (7.9, 28.9, 31.85, 16),
            (8.45, 28.86, 31.8, 35),
            (9, 28.83, 31.7),
            (14, 28.2, 30.9),
            (20, 26.5, 29.1),
            (25, 24.1, 26.8),
            (29, 20.4, 22.7),
            (33.5, 14.8, 16.7),
            (36, 8.5, 10),
            (36.6, 4, 5),
        ],
        base=254,
    )


def bow():
    # The long axis runs along Z. The outside of the knot leans inward
    # toward the scalp, a rotation in the XY plane.
    def point(s, h, d):
        return V((25.42 + 0.937 * d - 0.43 * h, 54.32 + 0.43 * d + 0.937 * h, s))

    def loop(s, w, h, off=0):
        return [
            point(s, off + h * y, w * x)
            for x, y in [
                (1, 0),
                (0.86, 0.63),
                (0.5, 0.96),
                (0, 1),
                (-0.67, 0.94),
                (-1, 0.64),
                (-1, 0),
                (-0.96, -0.65),
                (-0.6, -0.95),
                (0, -1),
                (0.6, -0.95),
                (0.93, -0.6),
            ]
        ]

    # Rings wind about +Z.
    last = None
    for z, w, h in [
        (-3.8, 3.55, 4.5),
        (-2.8, 4.1, 4.95),
        (0, 4.25, 5.1),
        (2.8, 4.1, 4.95),
        (3.8, 3.55, 4.5),
    ]:
        row = loop(z, w, h)
        if last:
            strip(last, row)
        else:
            disk(row, 240, False)
        last = row
    disk(row, 240)
    for sign in (-1, 1):
        last = None
        for z, w, h, off in [
            (3.5, 1.45, 3.95, 0.2),
            (6.3, 1.85, 5.7, 0.15),
            (9.6, 2.15, 7, 0.1),
            (15.9, 2.55, 8.7, 0),
            (18.8, 2.55, 8.95, 0),
            (19.65, 1.72, 8.45, 0),
            (20.7, 0.95, 5.45, 0.1),
            (21.19, 0.28, 1.35, 0.2),
        ]:
            row = loop(sign * z, w * 0.78, h, off)
            for idx in row:
                verts[idx].x += 1.1
            if last:
                strip(last, row, 255, True, sign < 0)
            else:
                disk(row, 230, sign < 0)
            last = row
        disk(row, 250, sign > 0)


def ribbons():
    for side in (-1, 1):

        def point(x, y, z, side=side):
            return V((side * (25.35 + 0.79 * x - 0.65 * y), 53 + 0.65 * x + 0.79 * y, z))

        def knot(z, w, h):
            return [
                point(w * x, h * y, z)
                for x, y in [(1, -0.7), (1, 0.7), (0.55, 1), (-1, 1), (-1, -1), (0.55, -1)]
            ]

        a, b, c = knot(-3, 1.95, 2.7), knot(0, 2.1, 2.85), knot(3, 1.95, 2.7)
        disk(a, 245, side < 0)
        strip(a, b, 255, True, side < 0)
        strip(b, c, 255, True, side < 0)
        disk(c, 245, side > 0)
        for sign in (-1, 1):
            prev = None
            # Creased loops with a split swallowtail silhouette.
            for z, w, h, cy, notch in [
                (2.6, 0.82, 2.45, 0.17, 0),
                (9, 2.6, 5.65, -0.4, 0),
                (13.1, 2.63, 6.7, -1.15, 0),
                (16.71, 1.55, 7.25, -1.55, 1.65),
            ]:
                row = [
                    point(w * x, cy + h * y, sign * (z - notch * cut))
                    for x, y, cut in [
                        (0.2, -1, 0),
                        (1, -0.49, 0.18),
                        (0.4, 0.1, 1),
                        (1, 0.56, 0.2),
                        (0.35, 1, 0),
                        (-0.8, 0.53, 0.92),
                        (-0.86, -0.46, 0.92),
                    ]
                ]
                if prev:
                    strip(prev, row, 255, True, side * sign < 0)
                else:
                    disk(row, 238, side * sign < 0)
                prev = row
            for f in [(0, 1, 6), (6, 1, 2), (6, 2, 5), (2, 3, 5), (3, 4, 5)]:
                face([row[i] for i in f], 240, True, side * sign < 0)


def ears():
    # Hand-placed landmarks run clockwise around the right ear.
    lip = [
        (34.6, 78.13, 6.5),
        (35.9, 66, 10.2),
        (35.92, 62, 10.98),
        (34.9, 53, 9.8),
        (32.1, 48, 8.4),
        (29.2, 44.3, 6.5),
        (24.6, 39.9, 4.4),
        (13.5, 42.9, -19.35),
        (6.8, 57.1, -7),
        (5.9, 62.2, -2.6),
        (15, 68.5, 0.2),
        (24.2, 73.4, 3.7),
    ]
    inner = [
        (31.45, 73.65, 5.9),
        (32.55, 68.3, 7.45),
        (32.7, 62.2, 9),
        (32.2, 55.8, 8.8),
        (30.2, 50.8, 7.8),
        (27.9, 47, 6.3),
        (23.2, 41.6, 5),
        (17.5, 48.4, 1.8),
        (11.6, 55.7, -0.1),
        (8.4, 59.8, -1),
        (11.9, 63, 0.4),
        (16, 65.5, 1.6),
    ]
    # The two ridges fold back from the tip and converge at the base.
    for sign in (-1, 1):

        def make(p, sign=sign):
            x, y, z = p
            return V((sign * x, y, z))

        outer = list(map(make, lip))
        inset = list(map(make, inner))
        strip(outer, inset, 253, True, sign > 0)
        # A shallow bowl behind the pale rim.
        center = Vector((22.8, 57.6, -1.2))
        mid = [make(Vector(p) * 0.61 + center * 0.39 - Vector((0, 0, 0.65))) for p in inner]
        strip(inset, mid, 202, True, sign > 0)
        inside = make(center)
        for i in range(12):
            face([mid[i], mid[(i + 1) % 12], inside], 201, True, sign > 0)
        spine = [
            make(p)
            for p in [
                (29, 73, 0),
                (23, 63, -8.8),
                (27, 54, -7.8),
                (34.45, 63, 3.35),
                (32.9, 52, 3.9),
                (17, 58, -10),
            ]
        ]
        ids = outer + spine
        # Clockwise as seen from the face.
        for f in [
            (0, 1, 15),
            (0, 15, 12),
            (1, 2, 15),
            (2, 3, 15),
            (3, 16, 15),
            (3, 4, 16),
            (4, 5, 16),
            (5, 6, 16),
            (6, 7, 16),
            (16, 7, 14),
            (15, 16, 14),
            (15, 14, 13),
            (15, 13, 12),
            (14, 7, 13),
            (13, 7, 17),
            (17, 7, 8),
            (17, 8, 9),
            (17, 9, 10),
            (17, 10, 13),
            (13, 10, 11),
            (13, 11, 12),
            (12, 11, 0),
        ]:
            face([ids[i] for i in f], 255, True, sign < 0)


def hijab():
    # Height, half-width, leading edge, nape, face aperture half-width,
    # depth of the lining. The opening runs into a deep, rounded recess.
    profile = [
        (-12.55, 35.34, 25.41, -42.01, 19, 0),
        (-9, 33.3, 24.7, -40.4, 19, 0),
        (-5, 30.4, 23.5, -38.2, 19, 0),
        (0, 28.2, 21, -35.8, 19, 0),
        (6, 27.7, 17.5, -33.85, 19, 0),
        (12, 28.4, 14.1, -33.5, 19.8, 0.5),
        (16, 28.9, 12.7, -33.9, 21.6, 2),
        (19, 29.2, 12, -34.7, 23.5, 4),
        (24, 29.7, 10.7, -36.3, 24.8, 8),
        (30, 30, 10.6, -37.9, 25.5, 10),
        (35, 30.1, 11.9, -38.8, 25.7, 11),
        (40, 30.25, 13.5, -39.1, 25.5, 12),
        (46, 29.8, 15.7, -38.4, 24.9, 13),
        (50, 29.3, 17.5, -37.1, 23.6, 13),
        (54, 28.5, 19.4, -35.2, 21.3, 11.6),
        (57, 27.4, 20.7, -33.2, 18, 9),
        (59.2, 26.2, 21.7, -31.6, 14.8, 6.8),
        (60.6, 25.1, 22.1, -30.4, 11, 4.5),
        (61.5, 24.1, 22.1, -29.5, 7.1, 2.5),
        (62, 23.4, 22, -28.9, 3.7, 0.75),
        (62.5, 22.9, 21.8, -28.3, 3, 0),
        (64.5, 20.2, 20.4, -25.8, 3, 0),
        (67, 16, 17, -21, 2, 0),
        (69, 12.4, 12.5, -16.4, 1, 0),
        (70.5, 8.5, 9, -11, 0.7, 0),
        (71.5, 4.4, 5, -5, 0.4, 0),
        (71.78, 1.5, 2, -2, 0.15, 0),
    ]
    prev = None
    for h, w, front, back, opening, depth in profile:
        # The shoulders flare out along an obliquely cut hem.
        slope = min(1, max(0, (13 - h) / 25.55))
        center = back + 0.51 * (front - back)
        blend = min(1, max(0, (h + 27) / 28)) if h < 38 else min(1, depth / 9)
        edge = front - (front - center) * (1 - sqrt(1 - (opening / w) ** 2)) * (1 - blend)
        edge -= blend * max(0, (h - 44) * 0.055) * opening / 19
        path = []
        for i in range(11):
            u = i / 10
            path.append(
                (
                    opening * u,
                    edge - depth * (1 - u * u) ** 0.94 + (1 - blend) * (front - edge) * (1 - u * u),
                )
            )
        for i in range(1, 8):
            a = i * pi / 14
            theta = asin(opening / w)
            theta += (pi / 2 - theta) * i / 7
            path.append(
                (
                    (1 - blend) * w * sin(theta) + blend * (opening + (w - opening) * sin(a)),
                    center
                    + (1 - blend) * (front - center) * cos(theta)
                    + blend * (edge - center) * cos(a),
                )
            )
        for i in range(1, 13):
            a = i * pi / 24
            path.append((w * cos(a), center + (back - center) * sin(a)))
        path += [(-x, z) for x, z in path[-2:0:-1]]
        row = [V((x, h - 0.245 * slope * z, z)) for x, z in path]
        if prev:
            strip(prev, row)
        else:
            disk(row, 174, False)
        prev = row
    disk(row)


def helmet():
    # Mirror the helmet UVs down the center. Draw the vents in model
    # space so their lengths are independent of the surface curvature.
    n = 64
    profile = [
        (42.4, 31.51, 28.97, -39.50, 1),
        (46, 30.9, 28.5, -38.6, 0.72),
        (50, 29.94, 28.05, -37.65, 0.36),
        (54, 28.5, 27.84, -35.25, 0.08),
        (58, 26.8, 27.1, -31.7, 0),
        (61.5, 24.7, 26.3, -27.45, 0),
        (64.8, 22.1, 25.2, -22.8, 0),
        (67.5, 19.2, 23.5, -18.1, 0),
        (69.8, 15.8, 21.1, -12.5, 0),
        (71.5, 11.8, 17.9, -7, 0),
        (72.65, 7.1, 14.2, -2, 0),
        (73.18, 4, 11.5, 1.6, 0),
        (73.38, 1.35, 9.5, 5.6, 0),
    ]

    def point(i, h, w, front, back, warp):
        a = i * tau / n
        c = cos(a)
        return (
            w * sin(a),
            h + warp * (6.45 if c > 0 else 4.1) * abs(c) ** 1.75,
            (front + back) / 2 + c * (front - back) / 2,
        )

    base = ring(n, tilt(37.55, -3.6, 11.6), 0, 29.48, 31.95)
    disk(base, 53, False)
    prev = base
    for p in [
        (42.05, 29.6, 27.3, -36.7, 0.99),
        (42.33, 29.8, 27.6, -37.1, 1),
        (42.4, 31.51, 28.97, -39.5, 1),
    ]:
        row = [V(point(i, *p)) for i in range(n)]
        strip(prev, row, 77 if prev == base else 64)
        prev = row
    for j, p in enumerate(profile[1:]):
        row = [V(point(i, *p)) for i in range(n)]

        def mapping(i, n, j=j):
            def uv(k, r):
                return ((3 + 250 * min(k, n - k) * 2 / n) / 256, (21 + 228 * r / 12) / 256)

            return [uv(i, j), uv(i + 1, j), uv(i + 1, j + 1), uv(i, j + 1)]

        strip(prev, row, mapping)
        prev = row
    disk(row, 241)
    # Sample the same parametric surface at texel centers.
    Y, X = (np.mgrid[64:1024, :1024] + 0.5) / 4
    a = np.pi * np.clip((X - 3) / 250, 0, 1)
    f = np.clip((Y - 21) / 228, 0, 1)
    h, w, front, back, warp = [np.interp(f, np.linspace(0, 1, len(profile)), v) for v in zip(*profile)]
    c = np.cos(a)
    z = (front + back + c * (front - back)) / 2
    y = h + warp * np.where(c > 0, 6.45, 4.1) * abs(c) ** 1.75
    x = w * np.sin(a)

    def ellipse(t, dist, width, power=2):
        return (abs(t) ** power + (dist / width) ** 2) < 1

    # Two longitudinal ports separated at the brow.
    vent = (z > 22) & ellipse((y - 58.9) / 8.45, x, 1.64, 2.7)
    vent |= (y > 58) & ellipse((z + 5.3) / 24.4, x, 2.32, 3.3)
    t = (y - 56.65) / 5.14
    vent |= (z > 15) & ellipse(t, x - (12.63 + 3.35 * t - 1.72 * t * t), 1.68 + 0.48 * t)
    t = (z + 2.5) / 14
    vent |= (x > 14) & ellipse(t, y - (61.9 + 6.05 * t - 1.65 * t * t), 1.7)
    atlas[16:] = np.where(vent, 246, 111).reshape(240, 4, 256, 4).mean((1, 3))


def build(number, generate):
    global verts, faces, texcoords, shading, atlas, palette
    bpy.ops.wm.read_factory_settings(use_empty=True)
    verts, faces, texcoords, shading = [], [], [], []
    atlas = np.full((256, 256), 255, dtype=np.uint8)
    palette = {}
    generate()
    name = f"hat_{number}"
    low, high, budget = BOUNDS[number - 1]
    xyz = np.asarray(verts)
    xyz = low + (xyz - xyz.min(0)) / np.ptp(xyz, axis=0) * np.subtract(high, low)
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([(x, -z, y) for x, y, z in xyz], [], faces)
    assert not mesh.validate()
    mesh.update()
    # Every edge of a closed component must have two opposite uses.
    edges = Counter((i, j) for f in faces for i, j in zip(f, f[1:] + f[:1]))
    assert all(count == 1 and edges[j, i] == 1 for (i, j), count in edges.items()), name
    for f, s in zip(mesh.polygons, shading):
        f.use_smooth = s
    mesh.set_sharp_from_angle(angle=radians({4: 100, 5: 93, 6: 84, 8: 72}.get(number, 49)))
    mesh.calc_loop_triangles()
    assert len(mesh.loop_triangles) <= 2 * budget
    uv = mesh.uv_layers.new(name="UVMap")
    uv.data.foreach_set("uv", np.asarray(texcoords, dtype=np.float32).ravel())
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    img = bpy.data.images.new(name, 256, 256, alpha=False)
    rgba = np.ones((256, 256, 4), dtype=np.float32)
    rgba[:, :, :3] = atlas[:, :, None] / 255
    img.pixels.foreach_set(rgba.ravel())
    img.pack()
    mat = bpy.data.materials.new(name)
    tree = mat.node_tree
    tex = tree.nodes.new("ShaderNodeTexImage")
    tex.image = img
    tex.location = (-600, 200)
    tree.links.new(tex.outputs["Color"], tree.nodes["Principled BSDF"].inputs["Base Color"])
    tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.75
    mat.use_backface_culling = True
    mesh.materials.append(mat)
    bpy.ops.export_scene.gltf(
        filepath=str(OUT / (name + ".glb")),
        export_format="GLB",
        export_yup=True,
        export_image_format="AUTO",
    )
    print(name, len(mesh.loop_triangles), "/", budget * 2)


if __name__ == "__main__":
    OUT.mkdir(exist_ok=True, parents=True)
    models = {1: cap, 2: beanie, 3: top_hat, 4: ribbons, 5: bow, 6: ears, 7: straw, 8: hijab, 9: helmet}
    selected = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    for index in map(int, selected or models):
        build(index, models[index])

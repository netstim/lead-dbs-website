#!/usr/bin/env python3
"""Writes what the pen of the home page's globe draws (assets/js/globe.js), from the same country map as tools/globe.py.

    python3 tools/globe_lines.py countries-50m.json

- assets/data/globe.bin: the coasts and the borders as lines, evened out. Little-endian: uint16 number of coasts, uint16 number of
  borders, uint16 points per line, then line by line longitude and latitude as int16 in 1/100 degree;
- assets/images/globe-countries.png: which country lies where, 2048 x 1024 px from 180° W and 90° N, grey value 0 for water, else the
  country's place in the ids of assets/data/globe.json, counted from 1.
It needs numpy and Pillow.
"""
import json
import pathlib
import sys

import numpy as np
from PIL import Image, ImageDraw

from globe import ANTARCTICA, OUT, countries

FINE = .16   # degrees a line may leave its true place


def simple(line, tolerance):
    """Douglas and Peucker: only the points that give a line its shape"""
    if len(line) < 3:
        return line
    a, b = line[0], line[-1]
    d = b - a
    l = np.hypot(*d)
    off = np.abs(d[0] * (line[:, 1] - a[1]) - d[1] * (line[:, 0] - a[0])) / l if l > 1e-9 else np.hypot(*(line - a).T)
    i = int(np.argmax(off))
    return np.vstack([simple(line[:i + 1], tolerance)[:-1], simple(line[i:], tolerance)]) if off[i] > tolerance else np.array([a, b])


def main(path):
    ids = json.loads(OUT.read_text())["ids"]
    image = Image.new("L", (2048, 1024))
    draw = ImageDraw.Draw(image)
    for code, polygons in countries(path).items():
        size = lambda polygon: np.ptp(np.array(polygon[0]) * [np.cos(np.radians(polygon[0][0][1])), 1], axis=0).max()
        for polygon in polygons:
            if size(polygon) < .9:   # an island without an outline of its own has no colour either
                continue
            for n, ring in enumerate(polygon):
                for around in (-360, 0, 360):   # what reaches over 180° goes on at the other side
                    draw.polygon([((x + 180 + around) / 360 * 2048, (90 - y) / 180 * 1024) for x, y in ring], fill=ids.index(code) + 1 if not n else 0)
    image.save(OUT.parent.parent / "images" / "globe-countries.png", optimize=True)
    topology = json.loads(pathlib.Path(path).read_text())
    scale, move = (np.array(topology["transform"][k]) for k in ("scale", "translate"))
    used = {}
    for shape in topology["objects"]["countries"]["geometries"]:
        if shape.get("id") == ANTARCTICA:
            continue
        for polygon in [shape["arcs"]] if shape["type"] == "Polygon" else shape.get("arcs", []):
            for ring in polygon:
                for i in ring:
                    used[i if i >= 0 else ~i] = used.get(i if i >= 0 else ~i, 0) + 1
    coasts, borders = [], []
    for i, count in used.items():
        line = np.cumsum(np.array(topology["arcs"][i], float), 0) * scale + move
        size = np.ptp(line * [np.cos(np.radians(line[:, 1].mean())), 1], axis=0).max()
        if count == 1 and np.allclose(line[0], line[-1]) and size < .9:   # an island no larger than a line is wide
            continue
        if np.allclose(line[0], line[-1]):   # a closed line has no two ends to start from
            half = int(np.argmax(np.hypot(*(line - line[0]).T)))
            line = np.vstack([simple(line[:half + 1], FINE)[:-1], simple(line[half:], FINE)])
        else:
            line = simple(line, FINE)
        (coasts if count == 1 else borders).append(line)
    lines = coasts + borders
    data = np.array([len(coasts), len(borders)] + [len(l) for l in lines], "<u2").tobytes() + np.round(np.vstack(lines) * 100).astype("<i2").tobytes()
    (OUT.parent / "globe.bin").write_bytes(data)
    print(f"globe.bin: {len(coasts)} coasts, {len(borders)} borders, {sum(map(len, lines))} points, {len(data) / 1024:.0f} KB; globe-countries.png: {(OUT.parent.parent / 'images' / 'globe-countries.png').stat().st_size / 1024:.0f} KB")


if __name__ == "__main__":
    main(sys.argv[1]) if len(sys.argv) == 2 else sys.exit(__doc__)

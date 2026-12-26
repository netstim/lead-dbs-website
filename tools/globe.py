#!/usr/bin/env python3
"""Writes the land of the home page's globe as dots (assets/data/globe.json, drawn by assets/js/globe.js), and the same land
flat for the map of the workshops on Community (data/land.json, layouts/_partials/workshop-map.html).

    python3 tools/globe.py countries-50m.json

The file is Natural Earth's country map (public domain) as the world-atlas package publishes it:
https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-50m.json. It runs by hand, only when the globe should look
different: another STEP makes its dots denser. It needs nothing but Python.

The dots stand on circles of latitude, STEP degrees apart and as far from each other, every other circle shifted by half
a step. Format:
- step, south: degrees between two circles, and the latitude of the first one;
- ids, pins: per country its ISO 3166 number, as in data/downloads.json, and where its pin stands (longitude, latitude);
- rows: per circle, eastwards from 180° W, how many dots in a row belong to what: count, country, count, country …
  (country: its place in ids counted from 1; 0 is water).

The flat map is an SVG path in degrees, x the longitude, y the latitude as on a Mercator map, growing to the south. A dashed line
of the width of a dot (dashes of no length, `step` apart, round ends) turns each of its strokes into a row of dots.
"""
import json
import math
import pathlib
import sys

OUT = pathlib.Path(__file__).resolve().parent.parent / "assets" / "data" / "globe.json"
STEP, SOUTH, NORTH = 1.25, -57.5, 84
ANTARCTICA = "010"
# where the pin of a large or spread-out country stands, and of places that are part of another country on this map
PINS = {"840": (-90, 38), "124": (-79, 45.5), "156": (114, 31), "076": (-46, -20), "643": (38, 55.5), "036": (147, -33),
        "356": (78, 20), "312": (-61.55, 16.25), "638": (55.53, -21.13)}


def countries(path):
    """The countries of a TopoJSON file: {id: [polygon, …]}, a polygon being its rings of (longitude, latitude)."""
    topology = json.loads(pathlib.Path(path).read_text())
    (sx, sy), (tx, ty) = topology["transform"]["scale"], topology["transform"]["translate"]
    arcs = []
    for arc in topology["arcs"]:
        x = y = 0
        points = []
        for dx, dy in arc:
            x, y = x + dx, y + dy
            points.append((x * sx + tx, y * sy + ty))
        arcs.append(points)

    def ring(indices):
        points = []
        for i in indices:
            for x, y in arcs[i] if i >= 0 else arcs[~i][::-1]:
                if points:   # across 180° E it goes on to 181° (Russia, Fiji)
                    x += 360 * round((points[-1][0] - x) / 360)
                points.append((x, y))
        return points

    found = {}
    for number, shape in enumerate(topology["objects"]["countries"]["geometries"]):
        polygons = [shape["arcs"]] if shape["type"] == "Polygon" else shape.get("arcs", [])
        if shape.get("id") != ANTARCTICA:   # five places have no number of their own: land like any other
            # an island group can share its country's number (Australia)
            found.setdefault(shape.get("id") or f"-{number}", []).extend([ring(r) for r in polygon] for polygon in polygons)
    return found


def spans(polygon, lat):
    """Where a circle of latitude lies inside a polygon: (from, to) in degrees of longitude."""
    cuts = sorted(x0 + (lat - y0) * (x1 - x0) / (y1 - y0) for ring in polygon for (x0, y0), (x1, y1) in zip(ring, ring[1:])
                  if (y0 <= lat) != (y1 <= lat))
    return zip(cuts[::2], cuts[1::2])


def middle(ring):
    """The centre of a ring and its area, both on a map true to area."""
    area = x = y = 0
    points = [(lon, math.sin(math.radians(lat))) for lon, lat in ring]
    for (x0, y0), (x1, y1) in zip(points, points[1:]):
        cross = x0 * y1 - x1 * y0
        area, x, y = area + cross / 2, x + (x0 + x1) * cross / 6, y + (y0 + y1) * cross / 6
    return (x / area, math.degrees(math.asin(y / area)), abs(area)) if area else (*ring[0], 0)


def flat(land, step=1.9, south=-56, north=82):
    """The land on a Mercator map, as rows of dots for a dashed line."""
    height = lambda lat: math.degrees(math.log(math.tan(math.radians(45 + lat / 2))))
    strokes = []
    for r in range(int((height(north) - height(south)) / (step * .866)) + 1):
        y = height(south) + r * step * .866
        lat = math.degrees(2 * math.atan(math.exp(math.radians(y)))) - 90 + 1e-6
        columns = {j for polygons in land.values() for polygon in polygons for start, end in spans(polygon, lat)
                   for j in range(math.ceil(start / step - .5 * (r % 2)), math.floor(end / step - .5 * (r % 2)) + 1)}
        for j in sorted(columns):
            if j - 1 not in columns:
                n = next(n for n in range(1, 999) if j + n not in columns)
                strokes.append(f"M{(j + .5 * (r % 2)) * step:.2f} {-y:.2f}h{(n - 1) * step + .01:.2f}")
    out = OUT.parent.parent.parent / "data" / "land.json"
    out.write_text(json.dumps({"step": step, "path": "".join(strokes)}) + "\n")
    print(f"{out.name}: {len(strokes)} rows of dots, {out.stat().st_size / 1024:.0f} KB")


def main(path):
    land = countries(path)
    flat(land)
    ids = sorted(land) + [code for code in PINS if code not in land]
    place = {code: i + 1 for i, code in enumerate(ids)}
    rows, dots = [], {}
    for r in range(int((NORTH - SOUTH) / STEP) + 1):
        lat = SOUTH + r * STEP + 1e-6
        count, shift = round(360 * math.cos(math.radians(lat)) / STEP), .5 * (r % 2)
        row = [0] * count
        for code, polygons in land.items():
            for polygon in polygons:
                for start, end in spans(polygon, lat):
                    first, last = ((lon + 180) / 360 * count - shift for lon in (start, end))
                    for j in range(math.ceil(first), math.floor(last) + 1):
                        row[j % count] = place[code]
                        dots.setdefault(code, []).append((360 * (j % count + shift) / count - 180, lat))
        runs = []
        for value in row:
            if runs and runs[-1] == value:
                runs[-2] += 1
            else:
                runs += [1, value]
        rows.append(runs)
    pins = []
    for code in ids:
        if code not in PINS:
            lon, lat, _ = max((middle(polygon[0]) for polygon in land[code]), key=lambda m: m[2])
            near = min(dots.get(code, [(lon, lat)]), key=lambda d: math.hypot((d[0] - lon) * math.cos(math.radians(lat)), d[1] - lat))
        pins += [round(v, 2) for v in PINS.get(code) or near]
    OUT.write_text(json.dumps({"step": STEP, "south": SOUTH, "ids": ids, "pins": pins, "rows": rows}, separators=(",", ":")) + "\n")
    print(f"{OUT.name}: {sum(map(len, dots.values()))} dots, {len(ids)} countries ({len(set(ids) - set(dots))} without a dot of their own), {OUT.stat().st_size / 1024:.0f} KB")


if __name__ == "__main__":
    main(sys.argv[1]) if len(sys.argv) == 2 else sys.exit(__doc__)

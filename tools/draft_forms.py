#!/usr/bin/env python3
"""Writes assets/data/draft.bin (and nuclei-forms.bin, its nuclei alone), the bodies and lines of the home page's drawing (assets/js/lib/journey.js, drawn by lib/draft.js).

    python3 tools/draft_forms.py <leaddbs>/templates/space/MNI152NLin2009bAsym

- the template's cortex, its folds a little evened out, and per point how deep it lies in a fold;
- the STN, GPi, GPe and red nucleus of DISTAL Nano (Ewert 2017);
- the sweet and the sour part of the Parkinson's map of the Human Dysfunctome Atlas (Hollunder 2024);
- from assets/data/story.bin (tools/line_drawings.py): the fibers with their scores and the electrodes.

Format, little-endian: uint32 length of a JSON head, padded to a multiple of 4: {meshes: [{name, points, faces, folds}], fibres: {lines,
points}, scores, leads}. Per mesh its points int16 x, y, z in 1/100 mm, with folds a uint8 per point, its faces uint16 a, b, c; then the
fibers: uint16 points per line, and line by line the points int16 x, y, z in 1/100 mm. Every block is padded to a multiple of 4.
It needs numpy, scipy, nibabel, scikit-image and pyvista.
"""
import json
import pathlib
import struct
import sys

import nibabel as nib
import numpy as np
import pyvista as pv
import scipy.io as sio
from scipy import ndimage as nd
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
from skimage import measure

DATA = pathlib.Path(__file__).resolve().parent.parent / "assets" / "data"
body = lambda v, f: pv.PolyData(np.asarray(v, float), np.c_[np.full(len(f), 3), f].ravel())
faces = lambda m: m.faces.reshape(-1, 4)[:, 1:]


def depth(m, even=4):
    """per point how much the surface bends inwards (1/mm), evened out over its neighbours"""
    m = m.compute_normals(auto_orient_normals=True, consistent_normals=True, split_vertices=False)
    v, f, n = np.asarray(m.points, float), faces(m), np.asarray(m.point_data["Normals"], float)
    e = np.unique(np.sort(np.r_[f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]], 1), axis=0)
    i, j = np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]]
    d = v[j] - v[i]
    k = (d * (n[j] - n[i])).sum(1) / np.maximum((d * d).sum(1), 1e-6)
    low = np.full(len(v), 1e9)
    np.minimum.at(low, i, k)
    W = coo_matrix((np.ones(len(i)), (i, j)), shape=(len(v),) * 2).tocsr()
    count = np.maximum(np.bincount(i, minlength=len(v)), 1)
    for _ in range(even):
        low = (low + W @ low / count) / 2
    return -low


def cortex(path, target):
    m, out = sio.loadmat(path), []
    for h in ("lh", "rh"):
        s = body(m[f"Vertices_{h}"], m[f"Faces_{h}"].astype(int) - 1).smooth_taubin(n_iter=60, pass_band=.012)
        fold = depth(s, 8)
        c = s.decimate(1 - target / s.n_cells).smooth_taubin(n_iter=16, pass_band=.12)
        out.append((np.asarray(c.points), faces(c), fold[cKDTree(s.points).query(c.points)[1]]))
    v, f, k = zip(*out)
    k, v, f = np.concatenate(k), np.vstack(v), np.vstack([f[0], f[1] + len(v[0])])
    k = np.clip((k - np.percentile(k, 55)) / (np.percentile(k, 97) - np.percentile(k, 55)), 0, 1)
    # a fold is a line: a patch that is about as wide as it is long is none
    e = np.r_[f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]
    e = e[(k[e] > .5).all(1)]
    _, part = connected_components(coo_matrix((np.ones(len(e)), e.T), shape=(len(v),) * 2), directed=False)
    deep = np.flatnonzero(k > .5)
    for p in np.unique(part[deep]):
        i = np.flatnonzero(part == p)
        if len(i) < 6 or np.ptp(v[i], axis=0).max() < 15:
            k[i] = np.minimum(k[i], .35)
    return v, f, k


def form(d, affine, target, smooth=.5):
    d = nd.gaussian_filter(np.pad(np.clip(np.nan_to_num(d), 0, None), 6), smooth / np.linalg.norm(affine[:3, :3], axis=0))
    v, f, _, _ = measure.marching_cubes(d / d.max(), .5)
    m = body(nib.affines.apply_affine(affine, v - 6), f).smooth_taubin(n_iter=60, pass_band=.03)
    m = m.compute_normals(auto_orient_normals=True, consistent_normals=True, split_vertices=False)
    m = m.decimate(max(0, 1 - target / m.n_cells)).compute_normals(auto_orient_normals=True, consistent_normals=True, split_vertices=False)
    return np.asarray(m.points), faces(m)


def main(space):
    meshes = {"cortex": cortex(space / "cortex/CortexHiRes.mat", 19000)}
    for name, target in {"STN": 900, "GPi": 1100, "GPe": 1500, "RN": 900}.items():
        for h in ("lh", "rh"):
            i = nib.load(space / "atlases/DISTAL Nano (Ewert 2017)" / h / f"{name}.nii.gz")
            meshes[f"{name}-{h}"] = form(i.get_fdata(), i.affine, target)
    for h in ("lh", "rh"):
        i = nib.load(space / "atlases/Human Dysfunctome Atlas (Hollunder 2024)" / h / "Sweet_Spot_PD.nii.gz")
        for name, sign in (("sweet", 1), ("sour", -1)):
            meshes[f"{name}-{h}"] = form(sign * np.nan_to_num(i.get_fdata()), i.affine, 500, .7)
    raw = (DATA / "story.bin").read_bytes()
    size = struct.unpack("<I", raw[:4])[0]
    story, at, fibres = json.loads(raw[4:4 + size]), 4 + size, []
    for g in story["groups"]:
        sizes = np.frombuffer(raw, "<u2", g["lines"], at)
        at += 2 * g["lines"]
        for n in sizes:
            first, steps = np.frombuffer(raw, "<i2", 3, at), np.frombuffer(raw, "i1", 3 * (int(n) - 1), at + 6).reshape(-1, 3)
            at += 6 + 3 * (int(n) - 1) + (int(n) if g["normals"] else 0)
            if g["name"] == "fibres":
                fibres.append(np.vstack([first, first + np.cumsum(steps, 0)]) / 20)
    pad = lambda b: b + b"\0" * (-len(b) % 4)
    mm = lambda v: pad(np.round(np.asarray(v) * 100).astype("<i2").tobytes())
    head = {"meshes": [], "fibres": {"lines": len(fibres), "points": sum(map(len, fibres))}, "scores": story["scores"], "leads": story["leads"]}
    out = b""
    for name, m in meshes.items():
        head["meshes"].append({"name": name, "points": len(m[0]), "faces": len(m[1]), "folds": len(m) > 2})
        out += mm(m[0]) + (pad(np.round(m[2] * 255).astype("u1").tobytes()) if len(m) > 2 else b"") + pad(m[1].astype("<u2").tobytes())
    out += pad(np.array([len(q) for q in fibres], "<u2").tobytes()) + mm(np.vstack(fibres))
    # the nuclei alone, for the drawings on Community and Download (assets/js/main/line-drawing.js)
    few = {name: m for name, m in meshes.items() if name[:2] in ("ST", "GP", "RN")}
    text = json.dumps({"meshes": [{"name": n, "points": len(m[0]), "faces": len(m[1]), "folds": False} for n, m in few.items()]}, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    (DATA / "nuclei-forms.bin").write_bytes(np.array([len(text)], "<u4").tobytes() + text + b"".join(mm(m[0]) + pad(m[1].astype("<u2").tobytes()) for m in few.values()))
    text = json.dumps(head, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    (DATA / "draft.bin").write_bytes(np.array([len(text)], "<u4").tobytes() + text + out)
    print("draft.bin:", ", ".join(f"{m['name']} {m['faces']}" for m in head["meshes"]), f"{len(fibres)} fibres, {(DATA / 'draft.bin').stat().st_size / 1024:.0f} KB")


if __name__ == "__main__":
    main(pathlib.Path(sys.argv[1]))

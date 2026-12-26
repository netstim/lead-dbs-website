#!/usr/bin/env python3
"""Writes the site's dotted drawings (assets/js/lib/dots.js) from the atlases and templates of Lead-DBS.

    python3 tools/line_drawings.py <leaddbs>/templates/space/MNI152NLin2009bAsym \\
        [--leads sub-*_desc-reconstruction.mat ... --mri edlow_flash25_200um.nii.gz]

The drawings at the head of a page (assets/js/main/line-drawing.js):
- assets/data/tracts.bin: streamlines of the DBS Tractography Atlas (Middlebrooks 2020), a sample of each tract;
- assets/data/nuclei.bin: outlines of the STN, GPi, GPe and red nucleus, slice by slice, from DISTAL Minimal
  (Ewert 2017);
- assets/data/distal.bin: the same four nuclei in finer slices, from DISTAL Nano (Ewert 2017), for the head of the
  download page, where an electrode stands in the STN on either side;
- assets/data/subcortex.bin: outlines of the basal ganglia, thalamus, hippocampus and amygdala, slice by slice from
  back to front, from the MNI PD25 atlas (Xiao 2017).

The journey on the home page (assets/js/story.js), only when --leads and --mri are given:
- assets/data/story.bin: the cortex of the template in sagittal slices, its folds evened out; the nuclei of DISTAL
  Minimal; streamlines of the DBS Tractography Atlas that pass the STN; the electrodes of the Lead Tutor cases, the
  first file's pair being the one the journey follows, with the value of the Parkinson's sweet spot map of the Human
  Dysfunctome Atlas (Hollunder 2024) at each contact; the sweet and the sour part of that map, and per streamline which
  of them it passes; an axial slice of the 7 T brain (Edlow 2019) at the target.

It runs by hand, only when a drawing changes. It needs numpy, scipy, nibabel, scikit-image and pyvista.

Format of the files, little-endian, coordinates in MNI space (right, anterior and superior positive):
- page heads: uint16 number of lines; per line uint8 group (its colour: 0 blue, 1 coral, 2 grey, 3 ochre, 4 teal, 5 brick, 6 slate) and uint8 number of points; then
  all points as int16 x, y, z in 1/100 mm;
- story.bin: uint32 length of a JSON head, padded to a multiple of 4: {groups: [{name, lines, points, normals}], scores, leads,
  slice}; per group its uint16 points per line, then line by line the first point as int16 x, y, z and the steps to the
  next ones as int8 x, y, z, all in 1/20 mm, and with normals an int8 per point: how far the surface faces right
  (x of its normal, in 1/127); last the slice's grey values, uint8.
"""
import argparse
import json
import pathlib

import nibabel as nib
import numpy as np
import scipy.io as sio
from scipy.ndimage import gaussian_filter, map_coordinates
from skimage import measure

OUT = pathlib.Path(__file__).resolve().parent.parent / "assets" / "data"
# tract: (streamlines per side, group); coral is the motor hyperdirect pathway
TRACTS = {"STN_motor_tract": (56, 1), "STN_associative_tract": (52, 0), "STN_limbic_tract": (84, 0), "DRTT": (44, 0),
          "NDRTT": (36, 0), "vtaPP_slMFB": (60, 0), "ATR": (50, 0)}
NUCLEI = {"GPe": 6, "GPi": 4, "STN": 3, "RN": 5}   # the hues DISTAL has in Lead-DBS
SUBCORTEX = {"caudate": 0, "nucleus_accumbens": 0, "putamen": 2, "thalamus": 0, "globus_pallidus_externus": 1,
             "globus_pallidus_internus": 1, "subthalamic_nucleus": 1, "red_nucleus": 1, "substantia_nigra": 2,
             "hippocampus": 2, "amygdala": 2}
UNIT = 20   # story.bin: steps per mm


def resample(line, step):
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line[:, :3], axis=0), axis=1))]
    t = np.linspace(0, d[-1], int(np.clip(round(d[-1] / step) + 1, 2, 255)))
    return np.stack([np.interp(t, d, line[:, i]) for i in range(line.shape[1])], axis=1)


def write(name, lines):
    head = np.array([[g, len(p)] for g, p in lines], "uint8")
    points = np.round(np.vstack([p for _, p in lines]) * 100).astype("<i2")
    data = np.array([len(lines)], "<u2").tobytes() + head.tobytes() + points.tobytes()
    (OUT / name).write_bytes(data)
    print(f"{name}: {len(lines)} lines, {len(points)} points, {len(data) / 1024:.0f} KB")


def tracts(folder, which, step=4):
    rng, out = np.random.default_rng(3), []
    for side in ("lh", "rh"):
        for name, (count, group) in which.items():
            m = sio.loadmat(folder / side / f"{name}.mat")
            lines = np.split(m["fibers"][:, :3], np.cumsum(m["idx"].ravel().astype(int))[:-1])
            out += [(group, resample(lines[i], step)) for i in rng.choice(len(lines), count, replace=False)]
    return out


def outlines(folder, structures, axis, gap, smooth=0, step=1):
    """The structures' outlines in slices `gap` mm apart along the axis (1 back to front, 2 bottom to top)."""
    out = []
    for side in ("lh", "rh"):
        for name, group in structures.items():
            img = nib.load(folder / side / f"{name}.nii.gz")
            size = np.abs(np.diag(img.affine)[:3])
            vol = gaussian_filter(np.pad(np.nan_to_num(img.get_fdata()), 3), smooth / size)
            origin = img.affine @ [-3, -3, -3, 1]
            first = round(-origin[axis] % gap / size[axis])   # every structure is cut at the same places
            for k in range(first, vol.shape[axis], max(1, round(gap / size[axis]))):
                for c in measure.find_contours(np.take(vol, k, axis=axis), vol.max() / 2):
                    mm = np.insert(c, axis, k, axis=1) @ img.affine[:3, :3].T + origin[:3]
                    if np.linalg.norm(np.diff(mm, axis=0), axis=1).sum() > 6:
                        out.append((group, resample(mm, step)))
    return out


# ---------------------------------------------------------------- the journey on the home page
def cortex(path, gap=4, step=3):
    """The template's cortex in sagittal slices from left to right: x, y, z and the x of the surface's normal. The
    folds are evened out until each gyrus is one calm form. A line runs so that the outside is on its left."""
    import pyvista as pv
    m, slices = sio.loadmat(path), {}
    for h in ("lh", "rh"):
        v, f = m[f"Vertices_{h}"].astype(float), m[f"Faces_{h}"].astype(int) - 1
        mesh = pv.PolyData(v, np.c_[np.full(len(f), 3), f].ravel()).smooth_taubin(n_iter=60, pass_band=.004)
        mesh = mesh.compute_normals(auto_orient_normals=True, consistent_normals=True, split_vertices=False)
        for x in np.arange(np.ceil(mesh.bounds[0] / gap) * gap, mesh.bounds[1], gap):
            cut = mesh.slice(normal=(1, 0, 0), origin=(x, 0, 0)).strip(join=True, max_length=100000)
            at = 0
            while at < len(cut.lines):
                ids = cut.lines[at + 1:at + 1 + cut.lines[at]]
                at += len(ids) + 1
                line, normal = np.asarray(cut.points[ids], float), np.asarray(cut.point_data["Normals"][ids], float)
                along = np.gradient(line, axis=0)
                if (np.cross([1, 0, 0], along) * normal).sum() < 0:
                    line, normal = line[::-1], normal[::-1]
                if np.linalg.norm(np.diff(line, axis=0), axis=1).sum() > 14:
                    slices.setdefault(float(x), []).append(resample(np.c_[line, normal[:, 0]], step))
    return [line for x in sorted(slices) for line in slices[x]]


def electrodes(files, sweet, hull):
    """Both electrodes of each reconstruction, the left one first: the centre of the lowest contact, the axis, where the
    first segment of the second ring faces, the radius, how far up the axis it leaves the brain, and per ring (its three
    segments one by one) the value of the sweet spot map, a share of the map's largest value."""
    import pyvista as pv
    m = sio.loadmat(hull)
    brain = [pv.PolyData(m[f"Vertices_{h}"].astype(float), np.c_[np.full(len(m[f"Faces_{h}"]), 3),
             m[f"Faces_{h}"].astype(int) - 1].ravel()) for h in ("rh", "lh")]
    maps = [nib.load(sweet / h / "Sweet_Spot_PD.nii.gz") for h in ("rh", "lh")]
    out = []
    for path in files:
        reco = sio.loadmat(path, squeeze_me=True, struct_as_record=False)["reco"]
        for side in (1, 0):
            c = np.array(reco.mni.coords_mm[side], float)
            if len(c) != 8:
                raise SystemExit(f"{path}: expected electrodes with eight contacts (1-3-3-1)")
            rings = np.array([c[0], c[1:4].mean(0), c[4:7].mean(0), c[7]])
            axis = (rings[3] - rings[0]) / np.linalg.norm(rings[3] - rings[0])
            face = c[1] - rings[1] - axis * ((c[1] - rings[1]) @ axis)
            hits, _ = brain[side].ray_trace(rings[0], rings[0] + axis * 200)
            img = maps[side]
            data = np.nan_to_num(img.get_fdata())
            at = np.linalg.inv(img.affine) @ np.c_[c, np.ones(8)].T
            value = map_coordinates(gaussian_filter(data, 2), at[:3], order=1) / np.abs(data).max()
            model = str(np.atleast_1d(reco.props)[side].elmodel)
            out.append({"at": np.round(rings[0], 2).tolist(), "axis": np.round(axis, 4).tolist(),
                        "face": np.round(face / np.linalg.norm(face), 4).tolist(),
                        "ring": round(float(np.linalg.norm(rings[3] - rings[0]) / 3), 3),
                        "r": {"M": .68, "B": .65, "A": .635}[model[0]], "out": round(float(((hits - rings[0]) @ axis).max()), 1),
                        "sweet": np.round(value, 2).tolist()})
    return out


def spots(folder):
    """The Parkinson's sweet spot map: outlines of where it is above half of its largest value (sweet) and below half of its
    smallest (sour), slice by slice from bottom to top; and the map itself, evened out, for `scores`."""
    out, maps = {"sweet": [], "sour": []}, {}
    for side in ("lh", "rh"):
        img = nib.load(folder / side / "Sweet_Spot_PD.nii.gz")
        data = gaussian_filter(np.nan_to_num(img.get_fdata()), 2)
        maps[side] = data, img.affine
        every = max(1, round(.44 / abs(img.affine[2, 2])))
        for name, field in (("sweet", data / data.max()), ("sour", data / data.min())):
            for k in range(0, data.shape[2], every):
                for c in measure.find_contours(field[:, :, k], .5):
                    line = nib.affines.apply_affine(img.affine, np.c_[c, np.full(len(c), k)])
                    if np.linalg.norm(np.diff(line, axis=0), axis=1).sum() > 2.5:
                        out[name].append(resample(line, .5))
    return out, maps


def scores(lines, maps):
    """Per fiber the mean of the map where the fiber passes it, -1 (through the sour part) to 1 (through the sweet part),
    0 for a fiber that passes neither."""
    out = []
    for line in lines:
        data, affine = maps["lh" if line[0][0] < 0 else "rh"]
        at = nib.affines.apply_affine(np.linalg.inv(affine), resample(np.asarray(line)[:, :3], .5))
        value = map_coordinates(data, at.T, order=1)
        hit = np.abs(value) > .1 * data.max()
        out.append(float(value[hit].mean() / (data.max() if value[hit].mean() > 0 else -data.min())) if hit.sum() > 1 else 0)
    return np.round(out, 2).tolist()


def mri(path, z, middle, reach, gap=.6):
    """Grey values of the slice at z on a grid of offset rows, within an ellipse about the middle; 0 outside."""
    img = nib.load(path)
    inv = np.linalg.inv(img.affine)
    rows, cols = int(2 * reach[1] / (gap * .866)) + 1, int(2 * reach[0] / gap) + 1
    x = middle[0] - reach[0] + gap * (np.arange(cols) + .5 * (np.arange(rows)[:, None] % 2))
    y = middle[1] - reach[1] + gap * .866 * np.repeat(np.arange(rows)[:, None], cols, 1)
    k = int(round((inv @ [0, 0, z, 1])[2]))
    plane = np.asarray(img.dataobj[:, :, k], float)
    plane = gaussian_filter(plane, gap * .4 / np.abs(img.affine[0, 0]))
    i, j = (inv @ np.stack([x.ravel(), y.ravel(), np.full(x.size, z), np.ones(x.size)]))[:2]
    v = map_coordinates(plane, [i, j], order=1).reshape(x.shape)
    inside = ((x - middle[0]) / reach[0]) ** 2 + ((y - middle[1]) / reach[1]) ** 2 < 1
    lo, hi = np.percentile(v[inside], [2, 99.5])
    v = np.round(np.clip((v - lo) / (hi - lo), 0, 1) * 254 + 1) * inside
    return {"z": z, "x": round(float(middle[0] - reach[0]), 2), "y": round(float(middle[1] - reach[1]), 2), "gap": gap,
            "rows": rows, "cols": cols}, v.astype("uint8")


def story(space, files, scan):
    distal, dysfunctome = space / "atlases/DISTAL Minimal (Ewert 2017)", space / "atlases/Human Dysfunctome Atlas (Hollunder 2024)"
    groups = {"cortex": cortex(space / "cortex/CortexHiRes.mat")}
    for name, gap in {"STN": .5, "GPi": .75, "GPe": 1, "RN": .75}.items():
        groups[name] = [line for _, line in outlines(distal, {name: 0}, axis=2, gap=gap, step=.8)]
    groups["fibres"] = [line for _, line in tracts(space / "atlases/DBS Tractography Atlas (Middlebrooks 2020)",
        {"STN_motor_tract": (70, 0), "STN_associative_tract": (60, 0), "STN_limbic_tract": (60, 0), "DRTT": (40, 0), "NDRTT": (20, 0)})]
    extra, maps = spots(dysfunctome)
    groups.update(extra)
    slice_, grey = mri(scan, -8.5, (0, -15), (52, 46))
    head = {"groups": [], "scores": scores(groups["fibres"], maps), "leads": electrodes(files, dysfunctome, space / "cortex/CortexHiRes.mat"), "slice": slice_}
    body = b""
    for name, lines in groups.items():
        normals = lines[0].shape[1] == 4
        head["groups"].append({"name": name, "lines": len(lines), "points": sum(map(len, lines)), "normals": normals})
        body += np.array([len(line) for line in lines], "<u2").tobytes()
        for line in lines:
            at = np.round(line[:, :3] * UNIT).astype(int)
            steps = np.diff(at, axis=0)
            if np.abs(steps).max() > 127:
                raise SystemExit(f"{name}: two points of a line are too far apart for the format")
            body += at[0].astype("<i2").tobytes() + steps.astype("i1").tobytes()
            if normals:
                body += np.round(np.clip(line[:, 3], -1, 1) * 127).astype("i1").tobytes()
    text = json.dumps(head, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    data = np.array([len(text)], "<u4").tobytes() + text + body + grey.tobytes()
    (OUT / "story.bin").write_bytes(data)
    print("story.bin:", ", ".join(f"{g['name']} {g['lines']}/{g['points']}" for g in head["groups"]),
          f"{len(head['leads'])} electrodes, slice {grey.shape}, {len(data) / 1024:.0f} KB")


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("space", type=pathlib.Path)
    ap.add_argument("--leads", type=pathlib.Path, nargs="+")
    ap.add_argument("--mri", type=pathlib.Path)
    a = ap.parse_args()
    if a.leads and a.mri:
        story(a.space, a.leads, a.mri)
    else:
        atlases = a.space / "atlases"
        write("tracts.bin", tracts(atlases / "DBS Tractography Atlas (Middlebrooks 2020)", TRACTS))
        write("nuclei.bin", outlines(atlases / "DISTAL Minimal (Ewert 2017)", NUCLEI, axis=2, gap=1))
        write("distal.bin", outlines(atlases / "DISTAL Nano (Ewert 2017)", NUCLEI, axis=2, gap=.75, smooth=.3))
        write("subcortex.bin", outlines(atlases / "MNI PD25 subcortical (Xiao 2017)", SUBCORTEX, axis=1, gap=2, smooth=.7))

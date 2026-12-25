"""Turns the knight of the Poly Haven chess set (Riley Queen, CC0, https://polyhaven.com/a/chess_set) into a
solid that glass can use, and writes tools/knight.npz for build_pieces.py.

The original is a coarse shape; its mane, eyes and grooves exist only in a picture of surface directions. Here the
shape is rounded, and every point is moved in or out until the surface really faces the way that picture says.

Run:  python tools/import_knight.py <folder>
The folder holds chess_set.gltf, chess_set.bin and chess_set_pieces_white_nor_gl_2k.jpg from that page. Only needed
again if the way the knight is made should change.
"""
import json, sys
from pathlib import Path
import numpy as np
from manifold3d import Manifold, Mesh
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.sparse import coo_matrix, identity
from scipy.sparse.linalg import spsolve

STEPS = 6            # each edge becomes this many
SCALE = 17.45        # its height becomes that of the rest of the set
FOOT = .30           # everything below this is cut off
OUT = Path(__file__).with_name("knight.npz")
unit = lambda a: a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-12)


def read(folder):
    doc, raw = json.loads((folder / "chess_set.gltf").read_text()), (folder / "chess_set.bin").read_bytes()
    node = next(n for n in doc["nodes"] if n["name"] == "piece_knight_white_01")
    prim = doc["meshes"][node["mesh"]]["primitives"][0]
    def get(i, kind, width):
        a = doc["accessors"][i]; v = doc["bufferViews"][a["bufferView"]]
        return np.frombuffer(raw, kind, a["count"] * width, v.get("byteOffset", 0) + a.get("byteOffset", 0)).reshape(-1, width)
    at = prim["attributes"]
    wide = "<u4" if doc["accessors"][prim["indices"]]["componentType"] == 5125 else "<u2"
    return get(at["POSITION"], "<f4", 3) * SCALE, unit(get(at["NORMAL"], "<f4", 3).astype(float)), get(at["TEXCOORD_0"], "<f4", 2).astype(float), get(prim["indices"], wide, 1).reshape(-1, 3).astype(int)


def finer(p, n, uv, tri):
    """Curved triangles (Vlachos 2001): the surface bends to agree with the directions at its corners."""
    P, N, T = p[tri], n[tri], uv[tri]
    w = np.array([(i, j, STEPS - i - j) for i in range(STEPS + 1) for j in range(STEPS + 1 - i)]) / STEPS
    a, b, c = w.T
    lean = lambda i, j: ((P[:, j] - P[:, i]) * N[:, i]).sum(-1, keepdims=True) * N[:, i]
    near = lambda i, j: (2 * P[:, i] + P[:, j] - lean(i, j)) / 3
    b210, b120, b021, b012, b102, b201 = near(0, 1), near(1, 0), near(1, 2), near(2, 1), near(2, 0), near(0, 2)
    e = (b210 + b120 + b021 + b012 + b102 + b201) / 6
    b111 = e + (e - P.mean(1)) / 2
    mix = lambda k, x: k[None, :, None] * x[:, None]
    pos = (mix(a**3, P[:, 0]) + mix(b**3, P[:, 1]) + mix(c**3, P[:, 2]) + 3 * (mix(a*a*b, b210) + mix(a*b*b, b120) + mix(b*b*c, b021)
           + mix(b*c*c, b012) + mix(a*c*c, b102) + mix(a*a*c, b201)) + 6 * mix(a*b*c, b111))
    flat = lambda x: np.einsum("kc,tcd->tkd", w, x)
    # which way the picture's right and up point on each triangle
    e1, e2, d1, d2 = P[:, 1] - P[:, 0], P[:, 2] - P[:, 0], T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]
    det = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]
    right = (e1 * d2[:, 1:] - e2 * d1[:, 1:]) * np.sign(det)[:, None]
    row = {(i, j): k for k, (i, j) in enumerate((i, j) for i in range(STEPS + 1) for j in range(STEPS + 1 - i))}
    small = []
    for i in range(STEPS):
        for j in range(STEPS - i):
            small.append((row[i, j], row[i + 1, j], row[i, j + 1]))
            if i + j < STEPS - 1: small.append((row[i + 1, j], row[i + 1, j + 1], row[i, j + 1]))
    faces = (np.array(small)[None] + (np.arange(len(tri)) * len(w))[:, None, None]).reshape(-1, 3)
    many = lambda x: np.repeat(x[:, None], len(w), 1)
    return pos.reshape(-1, 3), unit(flat(N)).reshape(-1, 3), flat(T).reshape(-1, 2), many(unit(right)).reshape(-1, 3), many(np.sign(det)[:, None]).reshape(-1, 1), faces


def main(folder):
    p, n, uv, tri = read(folder)
    # corners split along the picture's seams come together again
    _, first, same = np.unique(np.round(p / 1e-5).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    joined = np.zeros((len(first), 3)); np.add.at(joined, same.ravel(), n)
    apart = (unit(joined)[same.ravel()] * n).sum(1).min()
    print(f"{len(tri)} triangles, {len(first)} corners; directions along seams differ by at most {np.degrees(np.arccos(min(1, apart))):.1f} degrees")
    pos, nor, at, right, hand, faces = finer(p, n, uv, tri)

    img = np.asarray(Image.open(folder / "chess_set_pieces_white_nor_gl_2k.jpg").convert("RGB"), float) / 127.5 - 1
    img = np.stack([gaussian_filter(img[..., k], 1.2) for k in range(3)], -1)
    where = [at[:, 1] * img.shape[0] - .5, at[:, 0] * img.shape[1] - .5]
    m = unit(np.stack([map_coordinates(img[..., k], where, order=1, mode="nearest") for k in range(3)], -1))
    right = unit(right - (right * nor).sum(1, keepdims=True) * nor)
    up = np.cross(nor, right) * -hand                  # the picture's y runs downwards in the file
    want = unit(m[:, :1] * right + m[:, 1:2] * up + m[:, 2:] * nor)

    _, first, same = np.unique(np.round(pos / 2e-5).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    same = same.ravel()
    def gather(x): s = np.zeros((len(first), 3)); np.add.at(s, same, x); return unit(s)
    pos, nor, want, faces = pos[first], gather(nor), gather(want), same[faces]
    faces = faces[(faces[:, 0] != faces[:, 1]) & (faces[:, 1] != faces[:, 2]) & (faces[:, 0] != faces[:, 2])]

    # find how far each point moves along its own direction so that every edge lies across the wanted ones
    e = np.unique(np.sort(np.concatenate([faces[:, [0, 1]], faces[:, [1, 2]], faces[:, [2, 0]]]), 1), axis=0)
    i, j = e.T
    d = pos[j] - pos[i]; k = 1 / np.linalg.norm(d, axis=1)
    aim, rest = want[i] + want[j], nor[i] + nor[j]
    aim = unit(aim); rest = unit(rest)
    r = np.arange(len(e))
    A = coo_matrix((np.r_[(nor[j] * aim).sum(1) * k, -(nor[i] * aim).sum(1) * k], (np.r_[r, r], np.r_[j, i])), (len(e), len(pos))).tocsr()
    b = -(d * (aim - rest)).sum(1) * k
    move = spsolve((A.T @ A + identity(len(pos)) * 2.0).tocsc(), A.T @ b)
    print(f"points move by {np.abs(move).mean():.4f} on average, {np.abs(move).max():.4f} at most (a square is 1)")
    pos = pos + nor * move[:, None]
    pos = np.stack([pos[:, 2], pos[:, 1], -pos[:, 0]], 1)         # it looked along z; here knights look along x
    # its own foot goes: build_pieces.py puts it on the same foot as the other pieces
    horse = Manifold(Mesh(vert_properties=pos.astype("f4"), tri_verts=faces.astype("u4")))
    assert not horse.is_empty() and horse.volume() > 0, "the knight is not a solid"
    mesh = horse.trim_by_plane((0, 1, 0), FOOT).simplify(.0005).to_mesh()
    points, triangles = np.asarray(mesh.vert_properties, "f4")[:, :3], np.asarray(mesh.tri_verts, "u4")
    np.savez_compressed(OUT, points=points, triangles=triangles)
    print(OUT.name, OUT.stat().st_size // 1024, "KB,", len(points), "points,", len(triangles), "triangles")


if __name__ == "__main__":
    main(Path(sys.argv[1]))

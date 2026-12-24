"""Breaks each Skygambit piece into solid chunks and writes public/models/shards.glb.

Every chunk is the part of the piece nearest to one of a dozen centres. The centres are stored in the
file as well, so the cracks drawn on a piece run exactly where it is about to break.

Run:  python tools/build_shards.py      (after any change to build_pieces.py)
"""
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from manifold3d import Manifold, OpType
from build_pieces import MAKERS, OUT, shaded, write_glb

CHUNKS = 12
PATH = OUT.with_name("shards.glb")


def centres(solid, rng):
    """Spread the centres evenly through the solid: many guesses, then a few rounds of settling."""
    lo, hi = np.array(solid.bounding_box()).reshape(2, 3)
    pos = np.asarray(solid.to_mesh().vert_properties)[:, :3]
    # points between the surface and the axis are inside every one of these pieces
    p = pos[rng.integers(len(pos), size=6000)] * np.c_[(k := rng.random(6000) ** .5), np.ones(6000), k]
    p = p[rng.random(len(p)) < .35 + .65 * np.hypot(p[:, 0], p[:, 2]) / hi[0]]
    c = p[rng.choice(len(p), CHUNKS, replace=False)]
    for _ in range(3):                      # stopping early keeps the sizes uneven, as real breaks are
        near = ((p[:, None] - c[None]) ** 2).sum(-1).argmin(1)
        c = np.array([p[near == i].mean(0) if (near == i).any() else c[i] for i in range(CHUNKS)])
    return c


def broken(name):
    solid = MAKERS[name]()
    c = centres(solid, np.random.default_rng(sum(map(ord, name))))
    rough = solid.simplify(.0025)
    out, apart = [], []
    for i in range(CHUNKS):
        chunk = rough
        for j in range(CHUNKS):
            if i != j:
                n = c[i] - c[j]
                n = n / np.linalg.norm(n)
                chunk = chunk.trim_by_plane(tuple(n), float(n @ (c[i] + c[j]) / 2))
        assert not chunk.is_empty(), f"{name} chunk {i} is empty"
        out.append(shaded(chunk))
        away = c[i] - [0, c[:, 1].mean(), 0]
        apart.append(chunk.simplify(.011).translate(tuple(away * [.30, .16, .30])))
    ghost = shaded(Manifold.batch_boolean(apart, OpType.Add))      # the light, broken shape kept beside the board
    return name, c, out, ghost, solid.volume(), sum(abs(np.einsum("ij,ij->i", p[t[:, 0]], np.cross(p[t[:, 1]], p[t[:, 2]])).sum()) / 6 for p, _, t in out)


if __name__ == "__main__":
    parts, seeds = {}, {}
    with ProcessPoolExecutor(3) as pool:
        for name, c, chunks, ghost, whole, pieces in pool.map(broken, MAKERS):
            seeds[name] = np.round(c, 4).ravel().tolist()
            for i, chunk in enumerate(chunks):
                parts[f"{name}_{i}"] = chunk
            parts[f"{name}_ghost"] = ghost
            print(f"{name:7} {len(chunks)} chunks  {sum(len(t) for _, _, t in chunks):6} triangles, ghost {len(ghost[2]):5}  volume {pieces / whole:.3f} of the piece")
            assert .96 < pieces / whole < 1.02
    write_glb(parts, PATH, dict(seeds=seeds))
    print(PATH.name, PATH.stat().st_size // 1024, "KB")

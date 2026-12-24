"""Models the six Skygambit chess pieces and writes public/models/pieces.glb.

Shapes follow the reference pictures in design/ (classic Staunton glass set).
One board square is 1 unit. Each piece stands on y = 0; the knight looks along +x.

Run:  python tools/build_pieces.py      (needs numpy, scipy, scikit-image, manifold3d)
"""
import json, struct, sys
from pathlib import Path
import numpy as np
from scipy.interpolate import CubicSpline
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree
from skimage.draw import polygon as fill
from skimage.measure import marching_cubes
from manifold3d import CrossSection, JoinType, Manifold, Mesh, OpType

OUT = Path(__file__).resolve().parent.parent / "public" / "models" / "pieces.glb"
SEG = 72          # facets around a turned piece
CREASE = 38       # degrees; softer edges than this are shaded smooth
_ADD = OpType.Add


# ---------- turned (lathe) shapes ----------
def spline(pts, n=14):
    p = np.array([q[:2] for q in pts], float)
    if len(p) == 2:
        return [tuple(p[0]), tuple(p[1])]
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T) ** 0.5)]
    t = np.linspace(0, d[-1], n * len(p))
    return list(zip(CubicSpline(d, p[:, 0], bc_type="natural")(t),
                    CubicSpline(d, p[:, 1], bc_type="natural")(t)))


def profile(pts):
    """(r, y) is a curve point, (r, y, 1) is a corner."""
    out, run = [], [pts[0]]
    for p in pts[1:]:
        run.append(p)
        if len(p) == 3:
            out += spline(run)
            run = [p]
    if len(run) > 1:
        out += spline(run)
    return out


def turned(pts, soft=0.006):
    """Revolve a profile, rounding its corners so glass edges catch the light."""
    half = profile(pts)
    half = [(max(r, 0), y) for r, y in half]
    ring = half + [(-r, y) for r, y in reversed(half)]
    cs = CrossSection([ring])
    if cs.area() < 0.01:
        cs = CrossSection([ring[::-1]])
    R = JoinType.Round
    cs = cs.offset(-soft, R, 2, 24).offset(2 * soft, R, 2, 24).offset(-soft, R, 2, 24)
    cs = cs.simplify(0.0006)
    return Manifold.revolve(cs, SEG).rotate((-90, 0, 0))


def foot(R):
    return [(0, 0, 1), (R * .96, 0, 1), (R, .025), (R, .062, 1), (R * .965, .078, 1),
            (R * .925, .084, 1), (R * .925, .098, 1), (R * .97, .108, 1), (R * .985, .145),
            (R * .92, .19), (R * .80, .222, 1), (R * .785, .232, 1), (R * .785, .244, 1),
            (R * .83, .252, 1), (R * .83, .276, 1)]


def ball(r, y, start=-0.95, n=9):
    return [(r * np.cos(a), y + r * np.sin(a)) for a in np.linspace(start, np.pi / 2, n)]


def pawn():
    return turned(foot(.315) + [(.25, .283, 1), (.195, .325), (.135, .40), (.108, .49), (.10, .588, 1),
        (.168, .60, 1), (.19, .619), (.168, .638, 1), (.112, .648, 1), (.10, .668, 1)] + ball(.158, .79, -.88))


def rook():
    body = turned(foot(.36) + [(.285, .283, 1), (.236, .345), (.197, .46), (.182, .60), (.184, .715), (.19, .765, 1),
        (.232, .778, 1), (.246, .796), (.232, .814, 1), (.205, .824, 1), (.218, .868), (.268, .915, 1),
        (.276, 1.095, 1), (.198, 1.095, 1), (.190, 1.0, 1), (0, .985, 1)])
    cut = Manifold.cube((.40, .20, .072), True).translate((.26, 1.105, 0))
    return body - Manifold.batch_boolean([cut.rotate((0, 45 * i + 22.5, 0)) for i in range(8)], _ADD)


def bishop():
    body = turned(foot(.345) + [(.27, .283, 1), (.205, .345), (.148, .46), (.118, .61), (.108, .752, 1),
        (.186, .766, 1), (.205, .785), (.186, .804, 1), (.132, .813, 1), (.152, .836), (.132, .86, 1),
        (.106, .873, 1), (.146, .925), (.166, 1.0), (.148, 1.09), (.09, 1.185), (.043, 1.24, 1)] + ball(.052, 1.283))
    slit = Manifold.cube((.30, .034, .60), True).rotate((0, 0, 50)).translate((.150, 1.128, 0))
    return body - slit


def queen():
    body = turned(foot(.385) + [(.305, .283, 1), (.237, .35), (.17, .49), (.134, .69), (.12, .898, 1),
        (.206, .912, 1), (.227, .934), (.206, .956, 1), (.146, .966, 1), (.168, .991), (.146, 1.016, 1),
        (.12, 1.03, 1), (.126, 1.12), (.152, 1.24), (.216, 1.40, 1), (.196, 1.405, 1), (.17, 1.37, 1),
        (.155, 1.395), (.11, 1.445), (.045, 1.475, 1)] + ball(.054, 1.518))
    notch = Manifold.sphere(.041, 28).scale((1.5, 1, 1)).translate((.205, 1.417, 0))
    return body - Manifold.batch_boolean([notch.rotate((0, 40 * i, 0)) for i in range(9)], _ADD)


def king():
    body = turned(foot(.395) + [(.315, .283, 1), (.247, .35), (.18, .50), (.146, .71), (.13, .968, 1),
        (.216, .982, 1), (.238, 1.005), (.216, 1.028, 1), (.156, 1.038, 1), (.178, 1.063), (.156, 1.088, 1),
        (.13, 1.102, 1), (.137, 1.19), (.163, 1.31), (.208, 1.43, 1), (.216, 1.452), (.20, 1.468, 1),
        (.15, 1.497), (.085, 1.522), (.048, 1.532, 1), (.052, 1.55), (.034, 1.568, 1), (0, 1.57, 1)])
    # cross pattee: four flared arms with bevelled faces
    def arm():
        w0, w1, l, t, b = .021, .052, .098, .030, .010
        pts = []
        for x, w in ((0, w0), (l, w1)):
            pts += [(s * (w - b), x, z * t) for s in (1, -1) for z in (1, -1)]
            pts += [(s * w, x, z * (t - b)) for s in (1, -1) for z in (1, -1)]
        pts += [(s * (w1 - b), l + b, z * (t - b)) for s in (1, -1) for z in (1, -1)]
        return Manifold.hull_points(np.array(pts))
    arms = [arm().rotate((0, 0, a)) for a in (0, 90, 180, 270)]
    cross = Manifold.batch_boolean(arms, _ADD).translate((0, 1.655, 0))
    return body + cross


# ---------- the knight ----------
def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def curve(p, n=40):
    return np.array(spline(p, n))


def knight():
    outline = [
        [(.225, .20), (.250, .33), (.232, .46), (.165, .59), (.103, .69), (.088, .752)],               # chest, throat
        [(.088, .752), (.122, .735), (.172, .702), (.222, .668), (.266, .640), (.300, .632)],          # jaw, chin
        [(.300, .632), (.328, .648), (.334, .676), (.357, .694), (.384, .730), (.380, .782)],          # lips, muzzle
        [(.380, .782), (.338, .862), (.285, .945), (.232, 1.02), (.185, 1.082), (.120, 1.125)],        # nose, brow
        [(.120, 1.125), (.030, 1.142), (-.070, 1.115), (-.165, 1.035), (-.232, .91), (-.268, .76),
         (-.278, .60), (-.268, .44), (-.262, .32), (-.275, .20)],                                      # crest, back
    ]
    q = np.vstack([curve(c) for c in outline])
    s = 0.0068
    xs, ys, zs = np.arange(-.36, .46, s), np.arange(.18, 1.36, s), np.arange(0, .30, s)
    X, Y = np.meshgrid(xs, ys, indexing="ij")

    # signed distance to the side outline, measured against a dense polyline so it has no stair-steps
    closed = np.vstack([q, q[:1]])
    seg = np.hypot(*np.diff(closed, axis=0).T)
    d = np.r_[0, np.cumsum(seg)]
    keep = np.r_[True, seg > 1e-9]
    t = np.linspace(0, d[-1], 9000)
    dense = np.c_[np.interp(t, d[keep], closed[keep, 0]), np.interp(t, d[keep], closed[keep, 1])]
    dist = cKDTree(dense).query(np.c_[X.ravel(), Y.ravel()])[0].reshape(X.shape)
    inside = np.zeros(X.shape, bool)
    r, c = fill((dense[:, 0] - xs[0]) / s, (dense[:, 1] - ys[0]) / s, X.shape)
    inside[r, c] = True
    dep = gaussian_filter(np.where(inside, dist, -dist), 1.1)

    ss = smoothstep
    head = ss(.00, .15, X) * ss(.60, .74, Y)
    width = .232 - .105 * ss(.36, 1.0, Y)
    width = width * (1 - head) + head * (.138 - .060 * ss(.13, .34, X) - .030 * ss(.95, 1.10, Y))
    reach = .225 - .120 * head - .070 * ss(.75, 1.05, Y) * (1 - head)
    u = np.minimum(dep / reach, 1)
    u = np.where(u > .55, .55 + .45 * (1 - np.exp(-(u - .55) / .45 * 1.25)) / (1 - np.exp(-1.25)), u)

    def blob(cx, cy, sx, sy, a=0.0):
        dx, dy = X - cx, Y - cy
        return np.exp(-((dx * np.cos(a) + dy * np.sin(a)) / sx) ** 2 - ((-dx * np.sin(a) + dy * np.cos(a)) / sy) ** 2)

    def groove(pts, w):
        return np.exp(-(cKDTree(curve(pts, 60)).query(np.c_[X.ravel(), Y.ravel()])[0].reshape(X.shape) / w) ** 2)

    h = .034 * blob(.120, .838, .070, .088)                                                   # cheek
    h += -.034 * blob(.212, .955, .044, .026, -.95) + .030 * blob(.210, .952, .021, .017, -.95)   # socket, eye
    h += .022 * blob(.196, 1.000, .055, .015, -.85)                                          # brow
    h += .012 * blob(.262, .845, .070, .014, -1.0)                                           # face bone
    h += .020 * blob(.345, .765, .035, .040, -.8) - .034 * blob(.350, .775, .017, .011, -1.1)  # nostril
    h += -.036 * groove([(.375, .690), (.318, .700), (.262, .727), (.222, .757)], .0105)      # mouth
    h += .012 * groove([(.330, .662), (.290, .672), (.250, .700)], .016)                      # lower lip
    h += -.034 * groove([(.092, .748), (.052, .820), (.048, .910), (.082, 1.005), (.120, 1.06)], .017)  # jaw line
    h += -.014 * groove([(.02, .60), (.06, .48), (.10, .36)], .035)                           # neck hollow

    # mane: overlapping carved locks that follow the crest
    crest = curve(outline[4], 60)
    dc, ic = cKDTree(crest).query(np.c_[X.ravel(), Y.ravel()])
    dc, arc = dc.reshape(X.shape), np.r_[0, np.cumsum(np.hypot(*np.diff(crest, axis=0).T))][ic].reshape(X.shape)
    mw = .118 * ss(.03, .16, arc) * (1 - .30 * ss(.75, 1.05, arc)) + 1e-4
    phase = (arc + dc * .75) / .082
    saw = phase - np.floor(phase)
    lock = np.sin(np.pi * np.clip(saw, 0, 1) ** .72) ** .55
    band = (1 - ss(mw * .80, mw, dc)) * ss(.03, .10, arc) * (1 - ss(1.02, 1.10, arc))
    mane = band * (.040 * lock - .014)
    h = gaussian_filter(h, .8) + gaussian_filter(mane, .7)

    fade = np.clip(u * 2.2, 0, 1)
    rim = np.clip(1 - u, 0, None)
    Z = np.abs(zs)[None, None]
    zz = np.maximum(Z - (h * fade)[..., None], 0)
    field = (1 - np.sqrt((zz / width[..., None]) ** 2 + (rim ** 1.12)[..., None] ** 2 + 1e-6)) * .16

    # ears: two leaf shapes, scooped at the front, blended into the poll
    X3, Y3, Z3 = np.meshgrid(xs, ys, zs, indexing="ij")
    base, tip = np.array([.088, 1.085, .058]), np.array([.128, 1.300, .088])
    ax = tip - base
    L = np.linalg.norm(ax)
    ax /= L
    P = np.stack([X3 - base[0], Y3 - base[1], Z3 - base[2]], -1)
    k = P @ ax
    rel = P - k[..., None] * ax
    prof = .050 * np.sqrt(np.clip(1 - np.clip(k / L, -.6, 1) ** 2, 0, 1)) * (1 - .25 * np.clip(k / L, 0, 1))
    er = np.sqrt((rel[..., 0] / 1.15) ** 2 + rel[..., 1] ** 2 + (rel[..., 2] / .80) ** 2)
    ear = np.minimum(prof - er, L - k)
    sc = np.sqrt((X3 - (.140 + (Y3 - 1.10) * .16)) ** 2 + ((Z3 - (.066 + (Y3 - 1.10) * .16)) * 1.15) ** 2) - .027 * ss(1.335, 1.16, Y3)
    ear = np.minimum(ear, sc + .012 * ss(1.15, 1.10, Y3))
    m = .018
    w = np.clip(.5 + .5 * (ear - field) / m, 0, 1)
    field = field * (1 - w) + ear * w + m * w * (1 - w)

    field = np.concatenate([field[:, :, :0:-1], field], 2)
    field = gaussian_filter(field, .75)
    field[:, 0, :] = -1                                  # close the bottom
    field = np.pad(field, 1, constant_values=-1)
    v, f, _, _ = marching_cubes(field, 0)
    v = (v - 1) * s + [xs[0], ys[0], -zs[-1]]
    body = Manifold(Mesh(vert_properties=v.astype("f4"), tri_verts=f[:, ::-1].astype("u4")))
    if body.volume() < 0 or body.is_empty():
        body = Manifold(Mesh(vert_properties=v.astype("f4"), tri_verts=f.astype("u4")))
    body = max(body.decompose(), key=lambda b: b.volume()).simplify(.0007)
    stand = turned(foot(.36) + [(.288, .283, 1), (.292, .300), (.270, .322, 1), (0, .322, 1)])
    return body.trim_by_plane((0, 1, 0), .24) + stand


# ---------- export ----------
def shaded(m):
    mesh = m.calculate_normals(CREASE).to_mesh()
    vp = np.asarray(mesh.vert_properties, "f4")
    tri = np.asarray(mesh.tri_verts, "u4")
    pos, nor = vp[:, :3], vp[:, 3:6]
    nor = nor / np.maximum(np.linalg.norm(nor, axis=1, keepdims=True), 1e-9)
    face = np.cross(pos[tri[:, 1]] - pos[tri[:, 0]], pos[tri[:, 2]] - pos[tri[:, 0]])
    if (face * nor[tri].mean(1)).sum() < 0:
        nor = -nor
    return pos, nor.astype("f4"), tri


def write_glb(parts, path=OUT, extras=None):
    # KHR_mesh_quantization: 16-bit positions and normals, half the size
    blob, views, acc, meshes, nodes = b"", [], [], [], []
    def add(a, target, kind, comp, minmax=False):
        nonlocal blob
        views.append(dict(buffer=0, byteOffset=len(blob), byteLength=a.nbytes, target=target))
        blob += a.tobytes() + b"\0" * (-a.nbytes % 4)
        e = dict(bufferView=len(views) - 1, componentType=comp, count=len(a) if kind != "SCALAR" else a.size, type=kind)
        if minmax:
            e.update(min=a.min(0).tolist(), max=a.max(0).tolist())
        acc.append(e)
        return len(acc) - 1
    for name, (p, n, t) in parts.items():
        mid, half = (p.max(0) + p.min(0)) / 2, float((p.max(0) - p.min(0)).max() / 2)
        q = np.zeros((len(p), 4), "<i2"); q[:, :3] = np.round((p - mid) / half * 32767)
        o = np.zeros((len(n), 4), "<i2"); o[:, :3] = np.round(n * 32767)
        def packed(a, comp, stride, **more):
            nonlocal blob
            views.append(dict(buffer=0, byteOffset=len(blob), byteLength=a.nbytes, byteStride=stride, target=34962))
            blob += a.tobytes()
            acc.append(dict(bufferView=len(views) - 1, componentType=comp, normalized=True, count=len(a), type="VEC3", **more))
            return len(acc) - 1
        at = packed(q, 5122, 8, min=q[:, :3].min(0).tolist(), max=q[:, :3].max(0).tolist())
        prim = dict(attributes=dict(POSITION=at, NORMAL=packed(o, 5122, 8)),
                    indices=add(t.ravel().astype("<u2") if len(p) < 65536 else t.ravel(), 34963, "SCALAR", 5123 if len(p) < 65536 else 5125))
        meshes.append(dict(name=name, primitives=[prim]))
        nodes.append(dict(name=name, mesh=len(meshes) - 1, translation=mid.tolist(), scale=[half] * 3))
    doc = dict(asset=dict(version="2.0", generator="skygambit tools"), scene=0,
               extensionsUsed=["KHR_mesh_quantization"], extensionsRequired=["KHR_mesh_quantization"],
               scenes=[dict(nodes=list(range(len(nodes))), **(dict(extras=extras) if extras else {}))], nodes=nodes, meshes=meshes,
               accessors=acc, bufferViews=views, buffers=[dict(byteLength=len(blob))])
    js = json.dumps(doc, separators=(",", ":")).encode()
    js += b" " * (-len(js) % 4)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(struct.pack("<4sII", b"glTF", 2, 28 + len(js) + len(blob)) + struct.pack("<I4s", len(js), b"JSON") + js
                    + struct.pack("<I4s", len(blob), b"BIN\0") + blob)


MAKERS = dict(pawn=pawn, rook=rook, knight=knight, bishop=bishop, queen=queen, king=king)

if __name__ == "__main__":
    parts = {}
    for name, make in MAKERS.items():
        m = make()
        assert not m.is_empty() and m.volume() > 0, f"{name} is not a solid"
        parts[name] = shaded(m)
        lo, hi = np.array(m.bounding_box()).reshape(2, 3)
        print(f"{name:7} {m.num_tri():6} triangles  height {hi[1]:.3f}  y0 {lo[1]:.3f}  width {hi[0]-lo[0]:.3f}  solids {len(m.decompose())}")
    write_glb(parts)
    print(OUT.name, OUT.stat().st_size // 1024, "KB")

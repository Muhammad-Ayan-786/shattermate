"""Models the carved board frame and bakes the stone texture.

Writes public/models/board.glb   (nodes: frame, gold) and
       public/textures/marble.webp and blackstone.webp (grey, and they tile)
One square is 1 unit, the playing surface is y = 0 and runs from -4 to 4.

Run:  python tools/build_board.py      (same packages as build_pieces.py, plus Pillow)
"""
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates
from manifold3d import CrossSection, JoinType, Manifold
import build_pieces as bp

ROOT = Path(__file__).resolve().parent.parent
FACE = 0.68            # how far the fluted side stands out from the squares


def rail(points, soft=0.0):
    """Sweep a profile of (outward, height) points round the board with mitred corners."""
    cs = CrossSection([points])
    if cs.area() < 1e-6:
        cs = CrossSection([points[::-1]])
    if soft:
        R = JoinType.Round
        cs = cs.offset(-soft, R, 2, 20).offset(2 * soft, R, 2, 20).offset(-soft, R, 2, 20).simplify(0.0008)
    bar = Manifold.extrude(cs, 12).translate((4, 0, -6))
    # keep the part of the bar where |z| <= x, so four of them meet on the diagonals
    bar = bar.trim_by_plane((1, 0, 1), 0).trim_by_plane((1, 0, -1), 0)
    out = Manifold()
    for quarter in range(4):
        out += bar.rotate((0, 90 * quarter, 0))
    return out


def curve(pts):
    return [tuple(p) for p in bp.spline(pts, 6)]


def frame():
    top = [(0.0, -0.90), (0.0, 0.0), (0.565, 0.0), (0.575, -0.03)]
    ogee = curve([(0.60, -0.035), (0.655, -0.05), (0.70, -0.10), (0.735, -0.15)])
    side = [(0.735, -0.185), (FACE, -0.20), (FACE, -0.70)]
    foot = curve([(0.70, -0.71), (0.765, -0.745), (0.775, -0.79), (0.72, -0.835)])
    body = rail(top + ogee + side + foot + [(0.60, -0.90)], 0.007)

    # carved flutes, four to a square, and a sunk roundel on each corner block
    r = 0.088
    flute = Manifold.cylinder(0.30, r, r, 28).rotate((-90, 0, 0)).translate((0, -0.60, 0))
    flute += Manifold.sphere(r, 28).translate((0, -0.30, 0)) + Manifold.sphere(r, 28).translate((0, -0.60, 0))
    cuts = [flute.translate((4 + FACE + 0.022, 0, (i - 15.5) * 0.25)) for i in range(32)]
    dish = Manifold.cylinder(0.05, 0.17, 0.19, 40) - Manifold.cylinder(0.05, 0.115, 0.10, 40)
    dish = dish.rotate((0, 90, 0))
    for s in (-1, 1):
        cuts.append(dish.translate((4 + FACE - 0.03, -0.45, s * 4.34)))
    side_cuts = Manifold.batch_boolean(cuts, bp._ADD)
    for quarter in range(4):
        body -= side_cuts.rotate((0, 90 * quarter, 0))
    return body


def gold():
    line = lambda x0, x1, y0, y1: rail([(x0, y0), (x0, y1), (x1, y1), (x1, y0)], 0.002)
    return line(0.0, 0.032, -0.05, 0.006) + line(0.50, 0.512, -0.05, 0.004) + line(FACE - 0.05, 0.742, -0.196, -0.180) + line(FACE - 0.05, FACE + 0.014, -0.712, -0.700)


# ---------- stone ----------
N = 1024
rng = np.random.default_rng(23)


def noise(scale, stretch=(1, 1), power=1.8):
    """Tiling smooth noise: detail coarser than `scale` waves is flat, finer falls away."""
    f = np.fft.fftfreq(N) * N
    k = np.hypot(f[:, None] * stretch[0], f[None, :] * stretch[1]) / scale
    amp = np.where(k > 0, 1 / (1 + k ** (2 * power)), 0) * (k > 0.25)
    x = np.fft.ifft2(np.fft.fft2(rng.standard_normal((N, N))) * amp).real
    return x / x.std()


def bend(img, dx, dy):
    y, x = np.mgrid[:N, :N].astype(float)
    return map_coordinates(img, [y + dy, x + dx], order=1, mode="grid-wrap")


def veins(scale, width, warp, stretch, keep):
    """Lines where a noise field crosses zero, broken up so they swell, fade and stop."""
    line = np.abs(bend(noise(scale, stretch), noise(5) * warp, noise(5) * warp))
    present = np.clip((noise(4) - keep) / 0.9, 0, 1)
    return np.clip(1 - line / (width * (0.35 + present)), 0, 1) ** 1.4 * present


def stone():
    lean = (1, 0.42)
    clouds = bend(noise(5, lean), noise(4) * 40, noise(4) * 40)
    white = 0.86 + 0.050 * clouds + 0.018 * noise(26)
    white -= 0.34 * veins(4, 0.075, 34, lean, 0.1) + 0.20 * veins(9, 0.06, 22, lean, 0.25) + 0.05 * veins(4, 0.5, 40, lean, -0.2)
    black = 0.10 + 0.035 * noise(9) + 0.025 * noise(40)
    black += 0.85 * veins(5, 0.028, 30, (0.6, 1), 0.35) + 0.45 * veins(13, 0.035, 16, (0.6, 1), 0.3)
    return dict(marble=white, blackstone=black)


if __name__ == "__main__":
    parts = {}
    for name, make in dict(frame=frame, gold=gold).items():
        m = make()
        assert not m.is_empty() and m.volume() > 0, name
        parts[name] = bp.shaded(m)
        lo, hi = np.array(m.bounding_box()).reshape(2, 3)
        print(f"{name:6} {m.num_tri():6} triangles  {lo.round(3)} to {hi.round(3)}")
    bp.write_glb(parts, ROOT / "public" / "models" / "board.glb")
    for name, grey in stone().items():
        out = ROOT / "public" / "textures" / f"{name}.webp"
        Image.fromarray((np.clip(grey, 0, 1) * 255).round().astype("u1")).save(out, quality=90, method=6)
        print(out.name, out.stat().st_size // 1024, "KB")

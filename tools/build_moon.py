"""Paints the near side of the Moon for the Night theme: public/textures/moon.webp.
Its seas and large craters stand where they really are (latitude, longitude and width in km); the small craters are random.
Run: python tools/build_moon.py (needs numpy, scipy, Pillow)"""
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates, zoom

SIZE, OVER, R_KM = 640, 2, 1737.4
N = SIZE * OVER
rng = np.random.default_rng(11)
LIGHT = np.array([.74, .20, .64]); LIGHT /= np.linalg.norm(LIGHT)        # from the right: a waxing moon, with long shadows at the left

SEAS = [  # name, lat, lon (east +), width, how dark
    ("Imbrium", 33, -16, 1130, 1), ("Serenitatis", 28, 17.5, 680, 1), ("Tranquillitatis", 8.5, 31, 850, 1.1), ("Tranquillitatis S", 2, 25, 420, 1),
    ("Crisium", 17, 59, 520, 1.12), ("Fecunditatis", -6, 51.5, 640, .95), ("Fecunditatis N", 1, 50, 420, .9), ("Nectaris", -15.2, 35, 340, .92), ("Nubium", -20, -16, 690, .9),
    ("Humorum", -24.4, -38.6, 400, 1), ("Cognitum", -10, -23, 380, .88), ("Insularum", 5, -30, 560, .82), ("Vaporum", 13, 3.6, 250, .85), ("Medii", 1.5, 1.5, 260, .7),
    ("Procellarum N", 42, -56, 620, .9), ("Procellarum", 24, -56, 850, .95), ("Procellarum M", 8, -50, 850, 1), ("Procellarum S", -6, -46, 640, .92),
    ("Frigoris W", 57, -30, 330, .72), ("Frigoris", 58, -8, 330, .72), ("Frigoris M", 57, 14, 330, .72), ("Frigoris E", 55, 34, 300, .68), ("Roris", 52, -50, 380, .74),
    ("Aestuum", 11, -9, 260, .72), ("Humboldtianum", 57, 81, 270, .8), ("Smythii", -2, 86, 370, .7), ("Marginis", 13, 86, 350, .7), ("Grimaldi", -5.5, -68, 175, 1.2), ("Plato", 51.6, -9.4, 100, 1.25),
]
CRATERS = [  # name, lat, lon, width, rays
    ("Tycho", -43.3, -11.4, 85, 1), ("Copernicus", 9.6, -20.1, 93, .62), ("Kepler", 8.1, -38, 34, .5), ("Aristarchus", 23.7, -47.4, 42, .55), ("Proclus", 16.1, 46.8, 28, .42),
    ("Langrenus", -8.9, 61, 132, .16), ("Theophilus", -11.4, 26.4, 100, .1), ("Cyrillus", -13.2, 24, 98, 0), ("Catharina", -18, 23.6, 104, 0), ("Clavius", -58.4, -14.4, 231, 0), ("Ptolemaeus", -9.3, -1.9, 154, 0),
    ("Alphonsus", -13.4, -2.8, 119, 0), ("Arzachel", -18.2, -1.9, 97, 0), ("Eratosthenes", 14.5, -11.3, 59, 0), ("Archimedes", 29.7, -4, 83, 0), ("Aristoteles", 50.2, 17.4, 87, 0), ("Eudoxus", 44.3, 16.3, 67, .06),
    ("Posidonius", 31.8, 29.9, 95, 0), ("Gassendi", -17.6, -40.1, 110, 0), ("Petavius", -25.3, 60.4, 182, 0), ("Maginus", -50, -6.2, 163, 0), ("Longomontanus", -49.5, -21.7, 145, 0), ("Stevinus", -32.5, 54.2, 75, .34),
    ("Anaxagoras", 73.4, -10.1, 50, .3), ("Manilius", 14.5, 9.1, 39, .08), ("Menelaus", 16.3, 16, 27, .12), ("Bullialdus", -20.7, -22.2, 61, 0), ("Walther", -33, .7, 140, 0), ("Atlas", 46.7, 44.4, 87, 0), ("Hercules", 46.7, 39.1, 69, 0),
]

axis = (np.arange(N) + .5) / N * 2 - 1
X, Y = np.meshgrid(axis, -axis)
rr = X**2 + Y**2
Z = np.sqrt(np.clip(1 - rr, 0, 1))
P = np.stack([X, Y, Z], -1)


def at(lat, lon):
    a, o = np.radians(lat), np.radians(lon)
    return np.array([np.cos(a) * np.sin(o), np.sin(a), np.cos(a) * np.cos(o)])


def clouds(cells, octaves=5, fall=.55):
    total, amount, sum_ = np.zeros((N, N)), 1., 0.
    for i in range(octaves):
        k = min(cells * 2**i, N)
        g = rng.standard_normal((k + 3, k + 3))
        total += amount * zoom(g, N / k, order=3 if k < 200 else 1)[:N, :N]
        sum_ += amount**2; amount *= fall
    return total / np.sqrt(sum_)


bend = np.stack([clouds(6, 6, .62) * .042 for _ in range(2)] + [np.zeros((N, N))], -1)
Q = P + bend
Q /= np.maximum(np.linalg.norm(Q, axis=-1, keepdims=True), 1e-6)
away = lambda c, p=P: np.arccos(np.clip(p @ c, -1, 1)) * R_KM                 # km along the ground

sea = np.zeros((N, N))
for _, lat, lon, wide, dark in SEAS:
    d = away(at(lat, lon), Q) / (wide / 2)
    sea = np.maximum(sea, dark * np.clip((1.14 - d) / .42, 0, 1))
patchy = clouds(9, 6)
sea = np.clip(gaussian_filter(sea, OVER * 1.2) * (.86 + .13 * clouds(7, 5, .62)), 0, 1.3)
height, bright = np.zeros((N, N)), np.zeros((N, N))


def crater(c, wide, deep=1., soft=False):
    reach = wide * 1.1 / R_KM
    x, y = (c[0] + 1) / 2 * N, (1 - c[1]) / 2 * N
    w = int(reach * N / 2) + 3
    box = np.s_[max(0, int(y) - w):int(y) + w, max(0, int(x) - w):int(x) + w]
    if P[box].size == 0: return None
    d = np.arccos(np.clip(P[box] @ c, -1, 1)) * R_KM / (wide / 2)
    bowl = np.where(d < 1, -1 + .35 * np.clip(1 - d * 1.4, 0, 1) * (wide > 40) + np.clip(d - .62, 0, 1) ** 2 * 7, 0) * (d < 1)
    rim = np.exp(-((d - 1.04) / .20) ** 2)
    height[box] += (np.clip(bowl, -1, 0) * .8 + rim * .30) * deep * min(.15 * wide, 1.15 * wide**.33) * 1.5 * (.7 if soft else 1)      # km, a little deeper than true
    bright[box] += .05 * deep * np.exp(-((d - .95) / .30) ** 2)
    return box, d


for _, lat, lon, wide, rays in CRATERS:
    c = at(lat, lon); crater(c, wide)
    if not rays: continue
    d = away(c) / (wide / 2)
    east = np.cross([0, 1, 0], c); east /= np.linalg.norm(east); north = np.cross(c, east)
    turn = np.arctan2(P @ north, P @ east)
    spokes = np.interp((turn / (2 * np.pi)) % 1, np.linspace(0, 1, 97), np.append(s := gaussian_filter(rng.random(96), .8, mode="wrap"), s[0]))
    spokes = np.clip((spokes - .54) * 6.5, 0, 1) * np.clip(.55 + patchy * .4, 0, 1.2)
    far = 24 if rays == 1 else 11
    bright += rays * (np.exp(-d / 1.7) * .42 + spokes * .34 * np.clip(1 - d / far, 0, 1) ** 1.3 * np.clip(d / 1.6, 0, 1))
for wide in np.clip(9 * rng.random(5200) ** (-1 / 1.75), 0, 150):                    # few large, many small
    z, o = rng.uniform(-1, 1), rng.uniform(-np.pi / 2, np.pi / 2)
    c = np.array([np.sqrt(1 - z * z) * np.sin(o), z, np.sqrt(1 - z * z) * np.cos(o)])
    x, y = int((c[0] + 1) / 2 * (N - 1)), int((1 - c[1]) / 2 * (N - 1))
    if sea[y, x] > .45 and (wide > 22 or rng.random() < .55): continue              # the seas are younger and smoother
    crater(c, wide, rng.uniform(.4, 1), soft=wide > 60)
    if wide < 24 and rng.random() < .05: bright += .20 * np.exp(-(away(c) / wide) ** 2)

rough = clouds(60, 5) * .50 * (1 - .85 * np.clip(sea, 0, 1)) + clouds(18, 3) * 1.2 * (1 - .85 * np.clip(sea, 0, 1))
height = height + rough - 1.2 * np.clip(sea, 0, 1)
gy, gx = np.gradient(gaussian_filter(height, OVER * .55), 2 * R_KM / N)
normal = P - np.stack([gx, -gy, np.zeros((N, N))], -1) * 1.0
normal /= np.linalg.norm(normal, axis=-1, keepdims=True)
sun, smooth = np.clip(normal @ LIGHT, 0, 1), np.clip(P @ LIGHT, 0, 1)
shade = 2 * sun / (sun + np.clip(Z, .12, 1) * .9 + .12) * np.clip(smooth * 7, 0, 1)      # the moon hardly darkens towards its edge
ground = .56 + patchy * .045 + clouds(30, 5, .7) * .035 - sea * (.29 + patchy * .03) + bright * .50
grey = np.clip(ground, .05, 1.2) * shade
tint = 1 + np.clip(sea, 0, 1)[..., None] * np.array([-.035, 0, .05]) + (1 - np.clip(sea, 0, 1))[..., None] * np.array([.03, 0, -.045])
rgb = np.clip(grey[..., None] * tint * .80, 0, 1) ** (1 / 2.2)
edge = np.clip((1 - np.sqrt(rr)) * N / 2, 0, 1)
rgb = rgb * edge[..., None]
small = rgb.reshape(SIZE, OVER, SIZE, OVER, 3).mean((1, 3))
out = Path(__file__).resolve().parent.parent / "public" / "textures" / "moon.webp"
Image.fromarray((np.clip(small, 0, 1) * 255).round().astype("u1")).save(out, quality=86, method=6)
print(out.name, out.stat().st_size // 1024, "KB")

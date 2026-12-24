"""Writes public/textures/cloud-noise.bin: a 64x64x64 tiling volume, 2 bytes per cell.
Red = billowy base shape, green = fine detail. Run: python tools/build_noise.py"""
from pathlib import Path
import numpy as np
from scipy.spatial import cKDTree

N, rng = 64, np.random.default_rng(7)
axis = (np.arange(N) + .5) / N
grid = np.stack(np.meshgrid(axis, axis, axis, indexing="ij"), -1).reshape(-1, 3)


def cells(k):
    c = np.stack(np.meshgrid(*[np.arange(k)] * 3, indexing="ij"), -1).reshape(-1, 3)
    d = cKDTree((c + rng.random(c.shape)) / k % 1, boxsize=1).query(grid, workers=2)[0].reshape(N, N, N)
    return np.clip(1 - d * k / 1.05, 0, 1)


def smooth_noise(k):
    f = np.fft.fftfreq(N) * N
    r = np.sqrt(f[:, None, None] ** 2 + f[None, :, None] ** 2 + f[None, None, :] ** 2)
    x = np.fft.ifftn(np.fft.fftn(rng.standard_normal((N, N, N))) * np.exp(-((r - k) / (k * .5)) ** 2)).real
    return x / x.std()


norm = lambda x: np.clip((x - np.percentile(x, .5)) / np.ptp(np.percentile(x, [.5, 99.5])), 0, 1)
billow = .60 * cells(4) + .27 * cells(8) + .13 * cells(16)
base = norm(billow + .055 * smooth_noise(2) + .03 * smooth_noise(4))
detail = norm(.62 * cells(6) + .38 * cells(12))
out = Path(__file__).resolve().parent.parent / "public" / "textures" / "cloud-noise.bin"
out.parent.mkdir(parents=True, exist_ok=True)
(np.stack([base, detail], -1) * 255).round().astype("u1").tofile(out)
print(out.name, out.stat().st_size // 1024, "KB")

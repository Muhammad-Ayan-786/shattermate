"""Traces the outline of every piece for the small icons in the game screen (src/ui/outlines.ts).
Rerun it whenever a piece's shape changes, the knight included."""
import json, math, pathlib
import numpy as np
from PIL import Image, ImageDraw
from skimage.measure import approximate_polygon, find_contours
from build_pieces import MAKERS

OUT = pathlib.Path(__file__).parent.parent / "src/ui/outlines.ts"
PX, TALL = 300, 1.76          # pixels to a board unit; the king fills the icon's height

def outline(name, solid):
    mesh = solid.to_mesh()
    v, tri = np.asarray(mesh.vert_properties)[:, :3], np.asarray(mesh.tri_verts)
    side = v[:, 0] if np.ptp(v[:, 0]) >= np.ptp(v[:, 2]) else v[:, 2]          # the knight from its broad side
    size = int(TALL * PX) + 40
    img = Image.new("L", (size, size))
    draw = ImageDraw.Draw(img)
    pts = np.stack([side * PX + size / 2, size - 20 - v[:, 1] * PX], 1)
    for t in tri: draw.polygon([tuple(p) for p in pts[t]], fill=255)
    path = ""
    for c in find_contours(np.pad(np.asarray(img), 1), 127):
        if len(c) < 60: continue
        c = approximate_polygon(c, 1.6) - 1
        xy = [((x - size / 2) / PX / TALL * 24 + 8, 24 - (size - 20 - y) / PX / TALL * 24) for y, x in c[:-1]]
        path += "M" + "L".join(f"{x:.1f} {y:.1f}" for x, y in xy) + "Z"
    return path

lines = {name[0] if name != "knight" else "n": outline(name, make()) for name, make in MAKERS.items()}
OUT.write_text("import type { Kind } from '@/core/types'\n\n/* Made by tools/build_icons.py from the 3D pieces. Each stands in a box 16 wide and 24 high. */\n"
               "export const OUTLINES: Record<Kind, string> = {\n" + "".join(f"  {k}: '{p}',\n" for k, p in lines.items()) + "}\n", encoding="utf8", newline="\n")
print({k: len(p) for k, p in lines.items()})

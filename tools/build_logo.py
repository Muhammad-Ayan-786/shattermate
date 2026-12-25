"""Turns the lines of the logo's letters into outlines that can be cut in 3D: writes tools/logo.json.
Then `node tools/photos.mjs <address> logo` photographs them as chiselled letters, with the game's own two kings.
A * in the name is a king. Needs numpy and manifold3d."""
import json, re, sys
from pathlib import Path
import numpy as np
from manifold3d import CrossSection

NAME, CORE = "SHA**ERMATE", 3.5             # half the width of a letter's flat front; the bevel adds to it
SPACE, KING = 25, 62
LETTERS = {                                  # one line of even width, 100 high: width, path
    'S': (60, 'M56 21C52 10 43 4.5 31 4.5C16 4.5 6.5 13 6.5 25.5C6.5 39 16 44.5 31 48.5C47 53 57 59 57 73.5C57 87 46 95.5 31 95.5C17 95.5 7 89 3.5 76'),
    'H': (64, 'M4.5 0V100M59.5 0V100M4.5 49H59.5'),
    'A': (76, 'M4 100L38 14L72 100M16 70H60'),
    'E': (52, 'M52 4.5H4.5V95.5H52M4.5 49H46'),
    'R': (62, 'M4.5 100V4.5H33C48.5 4.5 57 14.5 57 28C57 41.500 48.5 51.5 33 51.5H4.5M33 51.5L59 100'),
    'T': (62, 'M0 4.5H62M31 4.5V100'),
    'M': (86, 'M5 100V16L43 70L81 16V100'),
    'K': (62, 'M4.5 0V100M57 0L5 58M25 37L60 100'),
    'Y': (68, 'M3 0L34 53L65 0M34 50V100'),
}

def lines(path):
    out, at = [], None
    for command, rest in re.findall(r'([MLHVC])([^MLHVC]*)', path):
        n = [float(v) for v in rest.split()]
        if command == 'M': at = np.array(n); out.append([at])
        elif command == 'L': at = np.array(n); out[-1].append(at)
        elif command == 'H': at = np.array([n[0], at[1]]); out[-1].append(at)
        elif command == 'V': at = np.array([at[0], n[0]]); out[-1].append(at)
        else:
            a, (b, c, d) = at, np.array(n).reshape(3, 2)
            for t in np.linspace(0, 1, 23)[1:]: out[-1].append((1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d)
            at = d
    return out

def thick(line, half):
    p = np.array(line); d = np.diff(p, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True)
    n = np.stack([-d[:, 1], d[:, 0]], 1)
    side = np.empty_like(p); side[0], side[-1] = n[0], n[-1]
    middle = n[:-1] + n[1:]; middle /= np.linalg.norm(middle, axis=1, keepdims=True)
    side[1:-1] = middle / np.sum(middle * n[1:], axis=1, keepdims=True)          # mitred corners
    ring = np.concatenate([p + side * half, (p - side * half)[::-1]]); u, v = ring.T
    return ring if np.sum(u * np.roll(v, -1) - v * np.roll(u, -1)) > 0 else ring[::-1]

x, letters, kings = 0, [], []
name = sys.argv[1] if len(sys.argv) > 1 else NAME
for c in name:
    if c == '*': kings.append(x + KING / 2); x += KING + (5 if name.count('*') > 1 and len(kings) == 1 else SPACE - 6); continue
    wide, path = LETTERS[c]
    shape = CrossSection()
    for l in lines(path): shape += CrossSection([thick(l, CORE)])
    rings = [np.asarray(r) for r in shape.simplify(.02).to_polygons()]
    letters.append([[[round(float(u + x), 3), round(float(100 - v), 3)] for u, v in r] for r in rings])
    x += wide + SPACE
out = Path(__file__).with_name('logo.json')
out.write_text(json.dumps({'wide': x - SPACE, 'letters': letters, 'kings': kings}))
print(name, 'width', x - SPACE, 'letters', len(letters), out.stat().st_size // 1024, 'KB')

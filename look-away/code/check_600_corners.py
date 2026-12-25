"""Computes the time in view again for 600 pairs of streets drawn at random.

It reads the packed files of the page (../data) but shares no code with the page or the notebook:
Shapely tests the lines between driver and cyclist against the building outlines.
Case: car at 25 mph, cyclist at 12 mph. Needs numpy and shapely.   Run: python check_600_corners.py
"""
import json
import struct
from pathlib import Path

import numpy as np
import shapely
from shapely import STRtree

DATA = Path(__file__).resolve().parent.parent / 'data'
MPH, STEP, EYE, LANE, LONGEST = 0.44704, 0.05, 2.4, 1.5, 12.0
CAR, CYCLIST = 25, 12

city = json.loads((DATA / 'city.json').read_text(encoding='utf8'))
raw = (DATA / 'corners.bin').read_bytes()
n, _, size, _ = struct.unpack_from('<IIII', raw, 0)
rec = [struct.unpack_from('<iiHHHBBhhhh25sIIBBH', raw, 16 + i * size) for i in range(n)]
points = np.frombuffer(raw, '<i2', offset=16 + n * size).reshape(-1, 2) / 10
page = np.array([r[11][city['driver'].index(CAR) * 5 + city['cross'].index(CYCLIST)] for r in rec]) * city['step']


def outlines(name):
    """The building outlines of one square kilometer, in meters."""
    b, p = (DATA / 'km' / f'{name}.bin').read_bytes(), 4
    corner = np.array([int(v) * 1000 for v in name.split('_')])
    for _ in range(struct.unpack_from('<H', b, 0)[0]):
        count = struct.unpack_from('<H', b, p + 2)[0]
        ring = np.frombuffer(b, '<i2', count=2 * count, offset=p + 4).reshape(-1, 2) / 10 + corner
        p += 4 + 4 * count
        if count >= 3:
            yield shapely.linearrings(np.vstack([ring, ring[:1]]))


tree = STRtree([ring for name in city['km'] for ring in outlines(name)])


class Way:
    """A street that leads away from the junction, moved to the side on which traffic comes in."""

    def __init__(self, line, direction, side):
        self.p, self.u, self.side = line, direction, side
        self.step = np.hypot(*np.diff(line, axis=0).T)
        self.sum = np.r_[0, np.cumsum(self.step)]

    def at(self, q):
        if q > self.sum[-1]:
            return None
        if q < 0:
            here, e = self.p[0] + self.u * q, self.u
        else:
            k = max(1, min(int(np.searchsorted(self.sum, q)), len(self.step)))
            e = (self.p[k] - self.p[k - 1]) / self.step[k - 1]
            here = self.p[k - 1] + e * (q - self.sum[k - 1])
        return here + self.side * np.array([-e[1], e[0]])


def time_in_view(i):
    r = rec[i]
    here, flags, u = np.array(r[:2]) / 10, r[5], np.array(r[7:11]) / 10000
    first, na, nc = r[13], r[14], r[15]
    car = Way(points[first:first + na], u[:2], LANE * (flags >> 1 & 1))
    other = Way(points[first + na:first + na + nc], u[2:], LANE * (flags >> 2 & 1))
    # the point where the two paths cross
    a, c = car.side * np.array([-u[1], u[0]]), other.side * np.array([-u[3], u[2]])
    sa, sc = np.linalg.solve(np.array([[u[0], -u[2]], [u[1], -u[3]]]), c - a)
    lines, times = [], []
    for t in np.arange(1, round(LONGEST / STEP) + 1) * STEP:
        eye, rider = car.at(sa + EYE + CAR * MPH * t), other.at(sc + CYCLIST * MPH * t)
        if eye is None or rider is None:
            break
        lines.append([here + eye, here + rider])
        times.append(t)
    if not lines:
        return 0.0
    hit = tree.query(shapely.linestrings(np.array(lines)), predicate='intersects')[0]
    if len(hit) == 0:
        return times[-1]
    return times[hit.min() - 1] if hit.min() else 0.0


pick = np.random.default_rng(11).choice(n, 600, replace=False)
diff = np.abs(np.array([time_in_view(i) for i in pick]) - page[pick])
far = pick[diff > 0.1001]
print(f'{len(pick)} of {n} pairs: {np.sum(diff <= 0.0501)} within 0.05 s, {np.sum(diff <= 0.1001)} within 0.1 s, largest difference {diff.max():.1f} s')
print(f'the others have {page[far].min():.1f} to {page[far].max():.1f} s of view on the page')

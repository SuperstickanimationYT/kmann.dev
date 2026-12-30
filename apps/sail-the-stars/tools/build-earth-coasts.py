"""Turn Natural Earth's coastlines into the small outline file Sail the Stars ships.

Usage: python -I tools/build-earth-coasts.py <folder with the raw downloads>
       (needs numpy)

Raw downloads: Natural Earth 1:10m ne_10m_land.geojson, ne_10m_minor_islands.geojson and
ne_10m_antarctic_ice_shelves_polys.geojson (public domain), github.com/nvkelso/natural-earth-vector/tree/master/geojson

data/planets/earth-coasts.bin is gzipped. Inside, little-endian: uint32 land outlines (inner ones are inland seas),
uint32 ice shelf outlines, uint32 corrected land outlines, a uint32 point count per outline, then every outline's points one after another as int8
steps east and north in units of 1/180 degree. Each outline's first step starts at 0 degrees. A step of -128 east
means the next four bytes hold the real one, as int16 east and int16 north.

Natural Earth's shore runs west of the launch pads, so KENNEDY_SPACE_CENTER adds the missing strip of land. Its beach
is a rough one placed by hand, good to about a kilometre.
"""

import gzip
import json
import struct
import sys
from pathlib import Path

import numpy as np

OUT = Path(__file__).resolve().parent.parent / 'data' / 'planets' / 'earth-coasts.bin'
UNITS_PER_DEGREE = 180
SIMPLIFY_KM = 1
SMALLEST_ISLAND_KM2 = 12
KM_PER_DEGREE = 111.2
LONG_STEP = -128
LONGEST_EDGE_DEGREES = 180
KENNEDY_SPACE_CENTER = np.array([(-80.65, 28.68), (-80.632, 28.66), (-80.607, 28.63), (-80.592, 28.608), (-80.575, 28.57), (-80.565, 28.54), (-80.66, 28.54), (-80.65, 28.68)])
NARROWEST_DEGREE = 0.2


def outlines(path):
    for feature in json.loads(path.read_text(encoding='utf8'))['features']:
        geometry = feature['geometry']
        for polygon in [geometry['coordinates']] if geometry['type'] == 'Polygon' else geometry['coordinates']:
            for ring in polygon:
                yield np.array([point[:2] for point in ring])


def in_km(ring):
    return ring * KM_PER_DEGREE * np.stack([np.maximum(np.cos(np.radians(ring[:, 1])), NARROWEST_DEGREE), np.ones(len(ring))], 1)


def area_km2(ring):
    x, y = in_km(ring).T
    return abs(np.dot(x[:-1], y[1:]) - np.dot(x[1:], y[:-1])) / 2


def simplified(ring):
    flat = in_km(ring)
    kept = np.zeros(len(ring), dtype=bool)
    middle = int(np.argmax(((flat - flat[0]) ** 2).sum(1)))
    kept[[0, middle, -1]] = True
    spans = [(0, middle), (middle, len(ring) - 1)]
    while spans:
        first, last = spans.pop()
        if last - first < 2:
            continue
        start, along = flat[first], flat[last] - flat[first]
        between = flat[first + 1:last] - start
        share = np.clip(between @ along / max(along @ along, 1e-12), 0, 1)
        away = np.hypot(*(between - share[:, None] * along).T)
        farthest = int(away.argmax())
        if away[farthest] > SIMPLIFY_KM:
            split = first + 1 + farthest
            kept[split] = True
            spans += [(first, split), (split, last)]
    return without_long_edges(ring[kept])


def without_long_edges(ring):
    long = np.flatnonzero(np.abs(np.diff(ring[:, 0])) > LONGEST_EDGE_DEGREES)
    return np.insert(ring, long + 1, (ring[long] + ring[long + 1]) / 2, axis=0)


def packed(ring):
    steps = np.diff(np.round(ring * UNITS_PER_DEGREE).astype(int), axis=0, prepend=[[0, 0]])
    short = lambda east, north: -128 < east < 128 and -128 <= north < 128
    return b''.join(struct.pack('<bb', *step) if short(*step) else struct.pack('<bbhh', LONG_STEP, 0, *step) for step in steps)


def kept(folder, *names):
    return [simplified(ring) for name in names for ring in outlines(folder / f'{name}.geojson') if area_km2(ring) >= SMALLEST_ISLAND_KM2]


def main():
    folder = Path(sys.argv[1])
    land = kept(folder, 'ne_10m_land', 'ne_10m_minor_islands')
    ice = kept(folder, 'ne_10m_antarctic_ice_shelves_polys')
    corrections = [KENNEDY_SPACE_CENTER]
    drawn = land + ice + corrections
    counts = [len(land), len(ice), len(corrections), *map(len, drawn)]
    data = gzip.compress(struct.pack(f'<{len(counts)}I', *counts) + b''.join(map(packed, drawn)), mtime=0)
    OUT.write_bytes(data)
    print(f'{len(land)} land and {len(ice)} ice outlines, {sum(map(len, drawn))} points, {len(data)} bytes')


main()

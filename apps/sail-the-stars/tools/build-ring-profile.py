"""Shrink Cassini's radio occultation of Saturn's rings into the profile Sail the Stars ships.

Usage: python tools/build-ring-profile.py <RSS_2005_123_X43_E_TAU_01KM.TAB>

Source: the Rev 7 egress X-band optical depth profile from the PDS Ring-Moon Systems Node, volume
CORSS_8001 (Marouf and others), at 1 km resolution sampled every 0.25 km:
https://pds-rings.seti.org/holdings/volumes/CORSS_8xxx/CORSS_8001/data/Rev007/Rev007E/Rev007E_RSS_2005_123_X43_E/
Radii take the file's own corrections for the improved pole and the timing offset. Where the rings are
too thick to measure, the optical depth is capped at the file's threshold, about 4. Thinner than
LOWEST_KEPT is taken as empty, since the noise is about that size.

data/rings/ring-profile.webp: a lossless grey image, WIDTH values per row, read left to right and top
to bottom, each the mean normal optical depth of one KM_PER_VALUE bin outward from START_KM. Grey 0
is empty; greys 1 to 255 code its natural log linearly between logLowest and logLowest + logSpan
in ring-profile.json.
"""

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

START_KM = 72800
END_KM = 136800
KM_PER_VALUE = 1
WIDTH = 1000
LOWEST_KEPT = 0.006
CODES = 255
OUT = Path(__file__).resolve().parent.parent / 'data' / 'rings'


def measured(path):
    table = np.loadtxt(path, delimiter=',', usecols=(0, 1, 2, 6, 8))
    radius = table[:, 0] + table[:, 1] + table[:, 2]
    depth = np.clip(table[:, 3], 0, table[:, 4])
    return radius, depth


def binned(radius, depth):
    count = (END_KM - START_KM) // KM_PER_VALUE
    bins = np.floor((radius - START_KM) / KM_PER_VALUE).astype(int)
    inside = (bins >= 0) & (bins < count)
    sums = np.bincount(bins[inside], weights=depth[inside], minlength=count)
    seen = np.bincount(bins[inside], minlength=count)
    return np.where(seen > 0, sums / np.maximum(seen, 1), 0)


def coded(depths):
    kept = depths >= LOWEST_KEPT
    logs = np.log(np.where(kept, depths, LOWEST_KEPT))
    log_lowest, log_span = float(np.log(LOWEST_KEPT)), float(logs.max() - np.log(LOWEST_KEPT))
    codes = np.where(kept, 1 + np.round((CODES - 1) * (logs - log_lowest) / log_span), 0).astype(np.uint8)
    return codes, log_lowest, log_span


def main(path):
    codes, log_lowest, log_span = coded(binned(*measured(path)))
    OUT.mkdir(exist_ok=True)
    Image.fromarray(codes.reshape(-1, WIDTH), 'L').save(OUT / 'ring-profile.webp', lossless=True, method=6)
    shape = {'startKm': START_KM, 'kmPerValue': KM_PER_VALUE, 'count': len(codes), 'width': WIDTH, 'logLowest': round(log_lowest, 5), 'logSpan': round(log_span, 5)}
    (OUT / 'ring-profile.json').write_text(json.dumps(shape, indent=2) + '\n')
    print(shape)


if __name__ == '__main__':
    main(Path(sys.argv[1]))

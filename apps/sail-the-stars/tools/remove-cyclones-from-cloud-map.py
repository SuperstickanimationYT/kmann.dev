"""Take the three cyclones out of Earth's cloud photo, because Sail the Stars draws recorded storms on top of it.

Usage: python tools/remove-cyclones-from-cloud-map.py <folder with the original earth-clouds.webp and earth-cloud-tops.webp>
       (needs numpy and Pillow)

On 21 March 2019 the photo caught Veronica and Trevor near Australia and Joaninha forming in the Indian Ocean.
Each is covered with clouds photographed that day at the same latitude over the eastern Pacific or the Atlantic.
"""

import sys
from pathlib import Path

import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parent.parent / 'data' / 'planets'
CYCLONES = [('Joaninha', -14, 66, -122), ('Veronica', -16, 118, -104), ('Trevor', -14, 145, 2)]
COVERED_DEGREES = 9
BLENDED_DEGREES = 14
QUALITY = {'earth-clouds.webp': 73, 'earth-cloud-tops.webp': 75}


def without_cyclones(values):
    height, width = values.shape
    latitude = 90 - (np.arange(height) + 0.5) * 180 / height
    longitude = (np.arange(width) + 0.5) * 360 / width - 180
    cleaned = values.astype(float)
    for _, north, east, donor_east in CYCLONES:
        eastward = ((longitude - east + 180) % 360 - 180)[None, :] * np.cos(np.radians(north))
        away = np.hypot(eastward, (latitude - north)[:, None])
        kept = np.clip((away - COVERED_DEGREES) / (BLENDED_DEGREES - COVERED_DEGREES), 0, 1)
        kept = kept * kept * (3 - 2 * kept)
        donor = np.roll(values, round((east - donor_east) * width / 360), axis=1)
        cleaned = kept * cleaned + (1 - kept) * donor
    return np.round(cleaned).astype(np.uint8)


for name, quality in QUALITY.items():
    photo = np.asarray(Image.open(Path(sys.argv[1]) / name).convert('L'))
    Image.fromarray(without_cyclones(photo), 'L').save(OUT / name, quality=quality, method=6)
    print(name, (OUT / name).stat().st_size, 'bytes')

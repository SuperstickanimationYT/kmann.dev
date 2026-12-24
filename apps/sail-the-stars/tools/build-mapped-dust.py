"""Shrink Edenhofer et al. (2024)'s 3D dust map into the small cube Sail the Stars ships.

Usage: python tools/build-mapped-dust.py <folder for the partial download>

Source: mean_and_std_xyz.fits from Zenodo record 10658339 (CC BY 4.0), the posterior mean of the
1.25 kpc map interpolated to 2 pc voxels, 1251 per side, heliocentric Galactic X (towards the centre),
Y (towards rotation) and Z (north), in units of ZGR23 extinction per parsec. The whole file is 14.9 GB,
so only every second Z slice within LAYER_TOP_PC of the plane is fetched, by HTTP range requests,
and averaged into CELL_PC cells as it arrives. Fetched slices are remembered in the folder, so an
interrupted download picks up where it stopped.

ZGR23 extinction is turned into V-band extinction by Edenhofer et al.'s factor V_PER_ZGR23.
data/dust/mapped-dust.webp: a nearly lossless grey atlas of Z layers, ATLAS_COLUMNS across, lowest Z first,
each layer with X running right and Y running down. Each grey codes the natural log of V magnitudes
per parsec linearly between logLowest and logLowest + logSpan in mapped-dust.json; cells thinner
than LOWEST_KEPT, or outside the map, get the lowest code.
"""

import json
import sys
import time
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image

SOURCE = 'https://zenodo.org/records/10658339/files/mean_and_std_xyz.fits?download=1'
SOURCE_SIDE = 1251
SOURCE_PC = 2
SOURCE_LOWEST_PC = -1250
FITS_BLOCK = 2880
DATA_START = 2 * FITS_BLOCK
SLICE_BYTES = SOURCE_SIDE * SOURCE_SIDE * 4
SLICE_STRIDE = 2
CELL_PC = 10
LAYER_TOP_PC = 400
REACH_PC = 1250
V_PER_ZGR23 = 2.8
LOWEST_KEPT = 1e-5
CODES = 255
ATLAS_QUALITY = 90
ATLAS_COLUMNS = 10
SOURCE_PER_CELL = CELL_PC // SOURCE_PC
CELLS = SOURCE_SIDE // SOURCE_PER_CELL
LAYERS = 2 * LAYER_TOP_PC // CELL_PC
OUT = Path(__file__).resolve().parent.parent / 'data' / 'dust'


def slice_indices():
    lowest = (-LAYER_TOP_PC - SOURCE_LOWEST_PC) // SOURCE_PC
    highest = (LAYER_TOP_PC - SOURCE_LOWEST_PC) // SOURCE_PC
    return range(lowest, highest + 1, SLICE_STRIDE)


def fetched_slice(index):
    start = DATA_START + index * SLICE_BYTES
    request = urllib.request.Request(SOURCE, headers={'Range': f'bytes={start}-{start + SLICE_BYTES - 1}', 'User-Agent': 'dust-map-downsampler'})
    for attempt in range(6):
        try:
            with urllib.request.urlopen(request, timeout=120) as response:
                raw = response.read()
            if len(raw) == SLICE_BYTES:
                return np.frombuffer(raw, dtype='>f4').reshape(SOURCE_SIDE, SOURCE_SIDE).astype(np.float64)
            print(f'slice {index}: short read of {len(raw)} bytes', flush=True)
        except OSError as error:
            print(f'slice {index}: {error}', flush=True)
        time.sleep(5 * (attempt + 1))
    raise SystemExit(f'slice {index} would not download')


def cell_sums(values):
    kept = values[:CELLS * SOURCE_PER_CELL, :CELLS * SOURCE_PER_CELL]
    valid = np.isfinite(kept)
    blocks = lambda grid: grid.reshape(CELLS, SOURCE_PER_CELL, CELLS, SOURCE_PER_CELL).sum(axis=(1, 3))
    return blocks(np.where(valid, kept, 0)), blocks(valid)


def streamed_sums(folder):
    folder.mkdir(parents=True, exist_ok=True)
    sums_path, counts_path, done_path = folder / 'total.npy', folder / 'seen.npy', folder / 'done.txt'
    sums = np.load(sums_path) if sums_path.exists() else np.zeros((LAYERS, CELLS, CELLS))
    counts = np.load(counts_path) if counts_path.exists() else np.zeros((LAYERS, CELLS, CELLS))
    done = {int(index) for index in done_path.read_text().split()} if done_path.exists() else set()
    for index in slice_indices():
        if index in done:
            continue
        height_pc = SOURCE_LOWEST_PC + SOURCE_PC * index
        layer = min(LAYERS - 1, (height_pc + LAYER_TOP_PC) // CELL_PC)
        slice_sums, slice_counts = cell_sums(fetched_slice(index))
        sums[layer] += slice_sums
        counts[layer] += slice_counts
        done.add(index)
        np.save(sums_path, sums)
        np.save(counts_path, counts)
        done_path.write_text(' '.join(map(str, sorted(done))))
        print(f'{len(done)}/{len(slice_indices())} slices, Z = {height_pc} pc', flush=True)
    return sums, counts


def coded_cells(sums, counts):
    extinction = V_PER_ZGR23 * np.where(counts > 0, sums / np.maximum(counts, 1), 0)
    logs = np.log(np.maximum(extinction, LOWEST_KEPT))
    log_lowest, log_highest = float(logs.min()), float(logs.max())
    codes = np.round(CODES * (logs - log_lowest) / (log_highest - log_lowest)).astype(np.uint8)
    return codes, log_lowest, log_highest - log_lowest


def atlas_of(codes):
    rows = -(-LAYERS // ATLAS_COLUMNS)
    atlas = np.zeros((rows * CELLS, ATLAS_COLUMNS * CELLS), dtype=np.uint8)
    for layer, cells in enumerate(codes):
        row, column = divmod(layer, ATLAS_COLUMNS)
        atlas[row * CELLS:(row + 1) * CELLS, column * CELLS:(column + 1) * CELLS] = cells
    return Image.fromarray(atlas, 'L')


def main(folder):
    sums, counts = streamed_sums(folder)
    codes, log_lowest, log_span = coded_cells(sums, counts)
    OUT.mkdir(exist_ok=True)
    atlas_of(codes).save(OUT / 'mapped-dust.webp', quality=ATLAS_QUALITY, method=6)
    shape = {'cells': [CELLS, CELLS, LAYERS], 'atlasColumns': ATLAS_COLUMNS, 'cellPc': CELL_PC, 'reachPc': REACH_PC, 'logLowest': round(log_lowest, 5), 'logSpan': round(log_span, 5)}
    (OUT / 'mapped-dust.json').write_text(json.dumps(shape, indent=2) + '\n')
    print(shape)


if __name__ == '__main__':
    main(Path(sys.argv[1]))

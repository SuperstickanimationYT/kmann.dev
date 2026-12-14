import html
import importlib.util
import io
import json
import math
import re
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import binary_fill_holes
from scipy.spatial import cKDTree

APP = Path(__file__).resolve().parent.parent
MANIFEST = APP / 'data' / 'releases.json'
SOLVER_SPEC = importlib.util.spec_from_file_location('solve_photos', Path(__file__).with_name('solve-photos.py'))
solver = importlib.util.module_from_spec(SOLVER_SPEC)
SOLVER_SPEC.loader.exec_module(solver)

ARCHIVES = {
    'heic': ('Hubble', 'https://esahubble.org/images/{}/', 'https://cdn.esahubble.org/archives/images/zoomable/{}/'),
    'weic': ('Webb', 'https://esawebb.org/images/{}/', 'https://cdn.esawebb.org/archives/images/zoomable/{}/'),
    'eso': ('ESO', 'https://www.eso.org/public/images/{}/', 'https://cdn.eso.org/images/zoomable/{}/'),
}
USER_AGENT = 'kmann.dev sky-survey release solver'
ZOOMIFY_TILE = 256
SOLVING_LONG_SIDE = 4096
UNKNOWN_FIELD_ARCMIN = 10
CONE_MARGIN = 1.3
GAIA_LIMIT = 19
GAIA_MOST = 20000
SCHEDULE = [(GAIA_LIMIT, 8, 1), (GAIA_LIMIT, 5, 2), (GAIA_LIMIT, 4, 3), (GAIA_LIMIT, 3, 3)]
PAGE_GUESS_REACH_PX = 120
OFFSET_BIN_PX = 3
OFFSET_VOTERS = 300
EMPTY_LEVEL = 0.004
DOWNLOAD_THREADS = 8


def fetch(url):
    request = urllib.request.Request(url, headers={'User-Agent': USER_AGENT})
    with urllib.request.urlopen(request, timeout=120) as response:
        return response.read()


def page_text(page):
    return html.unescape(re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', page)))


def sexagesimal(text, hours):
    parts = [float(p) for p in re.findall(r'[-+]?\d+(?:\.\d+)?', text)]
    sign = -1 if text.strip().startswith('-') else 1
    value = abs(parts[0]) + parts[1] / 60 + parts[2] / 3600
    return sign * value * (15 if hours else 1)


def release_facts(release_id):
    mission, page_url, tiles_url = ARCHIVES[re.match(r'[a-z]+', release_id).group()]
    page = fetch(page_url.format(release_id)).decode('utf-8', 'replace')
    text = page_text(page)
    title = html.unescape(re.search(r'<h1[^>]*>(.*?)</h1>', page, re.S).group(1)).strip()
    credit = re.search(r'Credit:\s*(.*?)\s*(?:About the Image|Usage of)', text).group(1).strip()
    ra = sexagesimal(re.search(r'Position \(RA\):\s*([\d. ]+)', text).group(1), hours=True)
    dec = sexagesimal(re.search(r'Position \(Dec\):\s*([-+\d.]+\D+[\d.]+\D+[\d.]+)', text).group(1), hours=False)
    field = re.search(r'Field of view:\s*([\d.]+) x ([\d.]+) arcminutes', text)
    north = re.search(r'North is ([\d.]+)\D+(left|right) of vertical', text)
    diagonal_arcmin = math.hypot(float(field.group(1)), float(field.group(2))) if field else UNKNOWN_FIELD_ARCMIN
    properties = fetch(tiles_url.format(release_id) + 'ImageProperties.xml').decode()
    width, height = (int(re.search(fr'{name}="(\d+)"', properties).group(1)) for name in ('WIDTH', 'HEIGHT'))
    return {
        'id': release_id, 'mission': mission, 'title': re.sub(r'\s*\|.*$', '', title), 'credit': credit,
        'link': page_url.format(release_id), 'tiles': tiles_url.format(release_id), 'size': [width, height],
        'near': (ra, dec), 'diagonalArcmin': diagonal_arcmin,
        'widthArcmin': field and float(field.group(1)),
        'northLeftOfVertical': north and math.radians(float(north.group(1))) * (1 if north.group(2) == 'left' else -1),
    }


def zoomify_levels(width, height):
    sizes = [(width, height)]
    while sizes[-1][0] > ZOOMIFY_TILE or sizes[-1][1] > ZOOMIFY_TILE:
        sizes.append((sizes[-1][0] // 2, sizes[-1][1] // 2))
    sizes.reverse()
    levels, first = [], 0
    for w, h in sizes:
        columns, rows = math.ceil(w / ZOOMIFY_TILE), math.ceil(h / ZOOMIFY_TILE)
        levels.append({'width': w, 'height': h, 'columns': columns, 'rows': rows, 'first': first})
        first += columns * rows
    return levels


def assembled_level(facts):
    levels = zoomify_levels(*facts['size'])
    index = max(i for i, level in enumerate(levels) if max(level['width'], level['height']) <= SOLVING_LONG_SIDE)
    level = levels[index]
    canvas = Image.new('RGB', (level['width'], level['height']))

    def tile(position):
        column, row = position
        group = (level['first'] + row * level['columns'] + column) // 256
        return position, Image.open(io.BytesIO(fetch(f"{facts['tiles']}TileGroup{group}/{index}-{column}-{row}.jpg"))).convert('RGB')

    positions = [(c, r) for r in range(level['rows']) for c in range(level['columns'])]
    with ThreadPoolExecutor(DOWNLOAD_THREADS) as pool:
        for (column, row), image in pool.map(tile, positions):
            canvas.paste(image, (column * ZOOMIFY_TILE, row * ZOOMIFY_TILE))
    return canvas


def page_placements(facts, width, height):
    if not facts['widthArcmin'] or facts['northLeftOfVertical'] is None:
        return []
    pixels_per_degree = width / (facts['widthArcmin'] / 60)
    theta = facts['northLeftOfVertical']
    north = np.array([-math.sin(theta), math.cos(theta)])
    guesses = []
    for parity in (1, -1):
        east = parity * np.array([-math.cos(theta), -math.sin(theta)])
        guesses.append(np.array([[width / 2, height / 2], [east[0], -east[1]], [north[0], -north[1]]]) * [[1, 1], [pixels_per_degree] * 2, [pixels_per_degree] * 2])
    return guesses


def shifted_by_votes(guess, stars, catalogue, tangent_point, width, height):
    standard, along = solver.standard_coordinates(catalogue[0][:OFFSET_VOTERS], tangent_point)
    predicted = solver.polynomial_terms(standard[along > 0], 1) @ guess
    near = cKDTree(stars[:, :2]).query_ball_point(predicted, PAGE_GUESS_REACH_PX)
    offsets = np.array([stars[j, :2] - predicted[i] for i, found in enumerate(near) for j in found])
    if len(offsets) == 0:
        return guess
    bins = np.arange(-PAGE_GUESS_REACH_PX, PAGE_GUESS_REACH_PX + OFFSET_BIN_PX, OFFSET_BIN_PX)
    counts, _, _ = np.histogram2d(offsets[:, 0], offsets[:, 1], bins=[bins, bins])
    peak_x, peak_y = np.unravel_index(np.argmax(counts), counts.shape)
    peak = np.array([bins[peak_x], bins[peak_y]]) + OFFSET_BIN_PX / 2
    agreeing = offsets[np.linalg.norm(offsets - peak, axis=1) < OFFSET_BIN_PX * 2]
    shifted = guess.copy()
    shifted[0] += np.median(agreeing, axis=0)
    return shifted


def solving_image(facts):
    image = assembled_level(facts)
    rgb = np.asarray(image, dtype=np.float32) / 255
    return image, rgb, binary_fill_holes(rgb.max(axis=2) > EMPTY_LEVEL)


def stars_of_placed_release(entry):
    image, rgb, mask = solving_image(release_facts(entry['id']))
    stars = solver.detect_stars(rgb, mask, diffuse_glow_removed=False)
    stretch = np.array(entry['size']) / np.array(image.size)
    coef = np.stack([entry['pixelFromStandard']['x'], entry['pixelFromStandard']['y']], -1)
    tangent_point = tuple(math.radians(angle) for angle in entry['tangentPoint'])
    vectors = np.array([solver.sky_from_standard(solver.standard_at_pixel(coef, star[:2] * stretch), tangent_point) for star in stars])
    return vectors, -2.5 * np.log10(stars[:, 2]), None


def solve_release(facts, reference=None):
    image, rgb, mask = solving_image(facts)
    radius = facts['diagonalArcmin'] / 2 / 60 * CONE_MARGIN
    catalogue = reference or solver.gaia_cone(facts['near'], radius, GAIA_LIMIT, GAIA_MOST)
    tangent_point = tuple(math.radians(angle) for angle in facts['near'])
    width, height = image.size
    stars = solver.detect_stars(rgb, mask, diffuse_glow_removed=False)
    attempts = [(tangent_point, *solver.grown_fit(stars, width, height, tangent_point, shifted_by_votes(guess, stars, catalogue, tangent_point, width, height), SCHEDULE[0][1], catalogue, SCHEDULE))
                for guess in page_placements(facts, width, height)]
    if not any(solver.trustworthy(attempt) for attempt in attempts):
        attempts += solver.triangle_attempts(rgb, mask, tangent_point, catalogue, radius, SCHEDULE)
    trusted = [attempt for attempt in attempts if solver.trustworthy(attempt)]
    if not trusted:
        best = min(attempts, key=lambda attempt: attempt[2], default=None)
        reason = f'best fit matches {best[3]} stars, {best[2]:.1f} px rms' if best else 'no star pattern matched'
        raise RuntimeError(f"{facts['id']}: not placed, {reason}")
    _, coef, rms, matched = min(trusted, key=lambda attempt: attempt[2])
    return image.size, tangent_point, coef, rms, matched


def manifest_entry(facts, solved_size, tangent_point, coef, rms, matched):
    width, height = solved_size
    full_width, full_height = facts['size']
    stretch = np.array([full_width / width, full_height / height])
    coef = np.vstack([coef, np.zeros((10 - len(coef), 2))]) * stretch
    corners = [solver.standard_at_pixel(coef, np.array(p, float)) for p in [(0, 0), (full_width, 0), (0, full_height), (full_width, full_height)]]
    axis = solver.tangent_basis(*tangent_point)[2]
    radius = max(math.degrees(math.acos(np.clip(solver.sky_from_standard(c, tangent_point) @ axis, -1, 1))) for c in corners)
    centre = solver.sky_from_standard(solver.standard_at_pixel(coef, np.array([full_width / 2, full_height / 2])), tangent_point)
    return {
        'id': facts['id'], 'mission': facts['mission'], 'title': facts['title'], 'credit': facts['credit'], 'link': facts['link'],
        'tiles': facts['tiles'], 'size': facts['size'],
        'centre': solver.ra_dec(centre),
        'radiusDegrees': round(radius * 1.02, 5),
        'tangentPoint': solver.ra_dec(axis),
        'pixelFromStandard': {name: [float(f'{c:.9g}') for c in coef[:, i]] for i, name in enumerate('xy')},
        'fit': {'stars': matched, 'rmsPixels': round(rms * float(stretch.mean()), 2)},
    }


def solve_and_record(release_id, manifest, reference_id):
    facts = release_facts(release_id)
    reference = reference_id and stars_of_placed_release(manifest[reference_id])
    entry = manifest_entry(facts, *solve_release(facts, reference))
    if reference_id:
        entry['fit']['reference'] = reference_id
    manifest[release_id] = entry
    print(f"{release_id}: {entry['title']}, {entry['fit']['stars']} stars, {entry['fit']['rmsPixels']} px rms at full size")


if __name__ == '__main__':
    manifest = {entry['id']: entry for entry in json.loads(MANIFEST.read_text(encoding='utf-8'))} if MANIFEST.exists() else {}
    failures = []
    reference_id = None
    for argument in sys.argv[1:]:
        if argument.startswith('--reference='):
            reference_id = argument[len('--reference='):]
            continue
        release_id = argument
        try:
            solve_and_record(release_id, manifest, reference_id)
        except Exception as error:
            failures.append(f'{release_id}: {error}')
            print(failures[-1], file=sys.stderr)
    MANIFEST.write_text(json.dumps(sorted(manifest.values(), key=lambda entry: entry['id']), indent=1, ensure_ascii=False), encoding='utf-8')
    sys.exit(1 if failures else 0)
